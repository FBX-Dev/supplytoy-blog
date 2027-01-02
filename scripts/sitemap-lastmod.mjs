/**
 * 构建期计算 sitemap 每页的**真实更新时间**（lastmod）。
 *
 * 来源优先级（都不是编造的构建时间）：
 *   1. 该文章 md 文件最近一次 git 提交的 committer 时间（`git log --name-only`）；
 *   2. 若 git 历史不可用（例如浅克隆、文件尚未提交），回退到 front-matter 的
 *      `published` 日期 —— 同样是真实内容日期，不会用 `Date.now()` 伪造；
 *   3. 分类页 / 枢纽页 / 首页取所辖文章 lastmod 的最大值；
 *   4. 无法归属的页面不写 lastmod（宁缺勿假）。
 *
 * 因为 CI 的 actions/checkout 默认 fetch-depth=1，deploy.yml 已补 `fetch-depth: 0`，
 * 保证线上构建与本地构建得到完全一致的真实时间戳。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const POSTS_DIR = path.resolve("src/content/posts");

function slugifyTaxonomy(name) {
	return name
		.trim()
		.toLowerCase()
		.replace(/\./g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

/** 读取全部文章的最近一次提交时间：relative path -> Date（首次出现即最新） */
function gitLastCommitByFile() {
	const map = new Map();
	try {
		const out = execFileSync(
			"git",
			["log", "--format=%cI", "--name-only", "--", "src/content/posts"],
			{ encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
		);
		let current = null;
		for (const raw of out.split(/\r?\n/)) {
			const line = raw.trim();
			if (/^\d{4}-\d{2}-\d{2}T/.test(line)) {
				current = line;
			} else if (current && line.startsWith("src/content/posts/")) {
				if (!map.has(line)) {
					const d = new Date(current);
					if (!Number.isNaN(d.getTime())) map.set(line, d);
				}
			}
		}
	} catch {
		// git 不可用时静默回退到 published
	}
	return map;
}

export function getSitemapLastMods() {
	const gitDates = gitLastCommitByFile();
	const now = new Date();
	const postDates = new Map(); // "/post/<slug>" -> Date
	const catDates = new Map(); // "/category/<slug>" -> Date
	let latest = null;

	const files = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith(".md"));
	for (const file of files) {
		const full = path.join(POSTS_DIR, file);
		const txt = fs.readFileSync(full, "utf8");
		const fm = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/);
		if (!fm) continue;
		const pub = fm[1].match(/^published:\s*(\d{4}-\d{2}-\d{2})/m);
		const cat = fm[1].match(/^category:\s*"?([^"\r\n]+)"?/m);
		const publishedDate = pub ? new Date(`${pub[1]}T00:00:00Z`) : null;
		const gitDate = gitDates.get(`src/content/posts/${file}`) ?? null;
		// 取两者中较晚且不超过当前的真实时间
		const candidates = [publishedDate, gitDate]
			.filter(
				(d) => d && !Number.isNaN(d.getTime()) && d.getTime() <= now.getTime(),
			)
			.sort((a, b) => b.getTime() - a.getTime());
		const date = candidates[0] ?? null;
		if (!date) continue;

		const postPath = `/post/${file.replace(/\.md$/, "")}`;
		postDates.set(postPath, date);
		if (!latest || date.getTime() > latest.getTime()) latest = date;
		if (cat) {
			const catPath = `/category/${slugifyTaxonomy(cat[1])}`;
			const prev = catDates.get(catPath);
			if (!prev || date.getTime() > prev.getTime()) catDates.set(catPath, date);
		}
	}

	return {
		postDates,
		catDates,
		latest,
		/** 给 @astrojs/sitemap 的 serialize 用的查询函数 */
		forPath(pathname) {
			if (pathname.startsWith("/post/")) return postDates.get(pathname);
			if (pathname.startsWith("/category/")) return catDates.get(pathname);
			if (
				pathname === "/" ||
				pathname === "/posts" ||
				pathname === "/categories" ||
				pathname === "/tags" ||
				pathname === "/friend-links"
			) {
				return latest;
			}
			return undefined;
		},
	};
}
