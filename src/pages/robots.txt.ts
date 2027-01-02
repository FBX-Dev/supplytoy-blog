import type { APIRoute } from "astro";

/**
 * robots.txt —— 站点级爬虫规则。
 *
 * 线上实际响应由两部分拼成：
 *  1. Cloudflare 在边缘注入的「Content Signals / AI 训练爬虫」段（`BEGIN Cloudflare
 *     Managed content`），由 CF 的 AI Crawl Control 管理，**不归本文件管**，
 *     也不该在这里硬编码一份 —— 否则 CF 改规则后两边会打架。
 *  2. 站点自己的规则，就是下面这段。
 *
 * 🔴 2027-01-02 SEO/GEO 修改：
 *   - 显式放行搜索爬虫与 AI 引用/检索爬虫（OAI-SearchBot、ChatGPT-User、
 *     PerplexityBot、Claude-SearchBot 等），让 GEO 场景能稳定抓取正文并引用。
 *   - **训练爬虫（GPTBot、ClaudeBot、CCBot、Google-Extended）维持站长既有策略**：
 *     本文件既不新增 Allow 也不新增 Disallow，完全交给 Cloudflare 边缘策略。
 *   - 每个显式 UA 组都复制完整的 Disallow 列表：按 robots.txt 规范，搜索引擎
 *     命中更具体的 UA 组后**只采用该组规则**，若显式组只写 `Allow: /`，
 *     `/admin`、`/search` 等反而会对这些爬虫放行，必须避免。
 *
 * 主机名口径统一为裸域 `https://supplytoy.com`（www 301 到裸域），
 * 与 canonical、sitemap.xml、llms.txt 同源。
 */
const DISALLOW_PATHS = [
	"/admin",
	"/search",
	"/unsubscribe",
	"/login",
	"/register",
	"/forgot-password",
	"/verify-email",
	"/reset-link",
	"/profile",
	"/submit-friend-link",
];

/** 搜索爬虫 + AI 引用/检索爬虫（不含训练爬虫） */
const EXPLICIT_ALLOW_AGENTS = [
	"Googlebot",
	"Bingbot",
	"Applebot",
	"OAI-SearchBot",
	"ChatGPT-User",
	"PerplexityBot",
	"Claude-SearchBot",
];

function group(userAgent: string): string {
	return [
		`User-agent: ${userAgent}`,
		"Allow: /",
		...DISALLOW_PATHS.map((p) => `Disallow: ${p}`),
	].join("\n");
}

const robotsTxt = [
	"# Search and AI citation crawlers are explicitly allowed.",
	"# AI training crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended)",
	"# remain governed by the site owner's existing Cloudflare settings.",
	...EXPLICIT_ALLOW_AGENTS.map(group),
	group("*"),
	`Sitemap: ${new URL("sitemap.xml", import.meta.env.SITE).href}`,
].join("\n\n");

export const GET: APIRoute = () => {
	return new Response(robotsTxt, {
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
		},
	});
};
