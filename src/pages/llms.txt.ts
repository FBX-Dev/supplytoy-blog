import { getSortedPostsList } from "@utils/content-utils";
import { getCategoryUrl } from "@utils/url-utils";
import type { APIRoute } from "astro";
import { siteConfig } from "@/config";

/**
 * /llms.txt —— 面向 AI 检索与引用场景的站点索引（llmstxt.org 约定）。
 *
 * 设计要点：
 *  1. 构建期从 content collection 实时生成，新增或修订文章后**自动刷新**，
 *     不需要手工维护一份会漂移的静态清单。
 *  2. 全站主机名统一取 `siteConfig.siteURL`（裸域 https://supplytoy.com），
 *     与 canonical、robots.txt、sitemap.xml 同源，避免 www/裸域两套口径。
 *  3. 索引只列可索引的规范页（首页、栏目、分类、文章正文）；
 *     tag 页、分页、搜索、后台一律不列。
 *  4. 引用规范只陈述站点事实（披露关系、canonical 口径、来源归属），
 *     不写用户数、 ratings、资质等无法核实的内容。
 */
const ORIGIN = new URL(siteConfig.siteURL).origin;

const CATEGORY_LABELS: Record<string, string> = {
	"ages-stages": "Ages & Stages",
	"buying-guides": "Buying Guides",
	"gift-ideas": "Gift Ideas",
	"play-learning": "Play & Learning",
	safety: "Safety",
	"toy-reviews": "Toy Reviews",
};

function absolute(path: string): string {
	return new URL(path, ORIGIN).href;
}

function clean(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

export const GET: APIRoute = async () => {
	const posts = await getSortedPostsList();

	// 分类按名称排序，保证每次构建的产物稳定可 diff
	const byCategory = new Map<string, typeof posts>();
	for (const post of posts) {
		const cat = clean(post.data.category || "Uncategorized");
		const list = byCategory.get(cat) ?? [];
		list.push(post);
		byCategory.set(cat, list);
	}
	const categories = [...byCategory.entries()].sort(([a], [b]) =>
		a.localeCompare(b),
	);

	const lines: string[] = [];
	lines.push(`# ${siteConfig.title}`);
	lines.push("");
	lines.push(
		`> ${siteConfig.subtitle}. Independent toy reviews, age-by-age buying guides, gift ideas, and toy safety explanations for parents and caregivers. All reviews are written in English and published at ${ORIGIN}.`,
	);
	lines.push("");
	lines.push("## Site positioning");
	lines.push("");
	lines.push(
		`- ${siteConfig.title} publishes ${posts.length} articles covering toy selection, age and stage guidance, play and learning, gift ideas, and toy safety.`,
	);
	lines.push(
		"- Editorial scope: practical guidance for parents and caregivers, grounded in publicly available guidance from bodies such as the U.S. Consumer Product Safety Commission (CPSC), the American Academy of Pediatrics (AAP), and the CDC where cited in the relevant article.",
	);
	lines.push(
		"- Reader-supported disclosure: SupplyToy is an Amazon Associate. Some product links earn a commission at no extra cost to the reader. There is no paid placement, and affiliate relationships are declared on every article.",
	);
	lines.push(
		"- Canonical host: apex domain only (`https://supplytoy.com`). `www` redirects 301 to the apex. Use apex URLs in all citations.",
	);
	lines.push("");
	lines.push("## Main sections");
	lines.push("");
	lines.push(
		`- [Home](${absolute("/")}): latest articles and site entry point.`,
	);
	lines.push(
		`- [All posts](${absolute("/posts")}): chronological article listing.`,
	);
	lines.push(
		`- [Categories](${absolute("/categories")}): all topic categories.`,
	);
	lines.push(
		`- [Tags](${absolute("/tags")}): topic index; individual tag pages are discovery aids and are not citation targets.`,
	);
	for (const [name] of categories) {
		lines.push(
			`- [${name}](${absolute(getCategoryUrl(name))}): category index.`,
		);
	}
	lines.push("");
	lines.push("## Representative pages");
	lines.push("");
	// 每个分类取最新一篇（已按发布时间倒序），作为代表页；均为真实存在的规范页
	const representatives = categories.map(([, list]) => list[0]).filter(Boolean);
	for (const post of representatives) {
		const desc = clean(post.data.description);
		const path = post.url ?? `/post/${post.id}`;
		lines.push(
			`- [${clean(post.data.title)}](${absolute(path)})${desc ? `: ${desc}` : ""}`,
		);
	}
	lines.push("");
	lines.push("## Citation guidance");
	lines.push("");
	lines.push(
		"- Cite the specific article's canonical URL (`https://supplytoy.com/post/<slug>`), together with its exact title and publication date, rather than citing this index or a category/tag listing page.",
	);
	lines.push(
		"- Attribute statistics, regulatory requirements, and health or safety guidance to the original authority named in the article (for example CPSC, CDC, AAP, or the relevant regulation), and quote the article's stated scope and date.",
	);
	lines.push(
		"- Do not present aggregate site figures, rankings, certifications, or user counts that are not explicitly stated on the cited article.",
	);
	lines.push(
		"- Do not cite tag pages, paginated list pages, search results, or admin pages; they are not canonical citation targets.",
	);
	lines.push(
		"- Preserve the reader-supported / Amazon Associate disclosure when summarizing commercial buying guidance.",
	);
	lines.push(
		`- For machine-readable sitemap metadata (including real last-updated timestamps), see [sitemap.xml](${absolute("/sitemap.xml")}); crawler rules are in [robots.txt](${absolute("/robots.txt")}).`,
	);
	lines.push("");
	lines.push(`## Full article index (${posts.length} pages)`);
	lines.push("");

	for (const [name, list] of categories) {
		const label =
			CATEGORY_LABELS[
				name
					.toLowerCase()
					.replace(/[^a-z0-9]+/g, "-")
					.replace(/^-+|-+$/g, "")
			] ?? name;
		lines.push(`### ${label}`);
		lines.push("");
		for (const post of list) {
			const date = post.data.published.toISOString().slice(0, 10);
			const desc = clean(post.data.description);
			const path = post.url ?? `/post/${post.id}`;
			lines.push(
				`- [${clean(post.data.title)}](${absolute(path)}) (${date})${desc ? `: ${desc}` : ""}`,
			);
		}
		lines.push("");
	}

	return new Response(`${lines.join("\n").trim()}\n`, {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
		},
	});
};
