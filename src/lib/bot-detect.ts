/**
 * Lightweight bot detection by User-Agent, used to keep crawlers and
 * link-preview fetchers out of analytics. An empty/missing UA counts as a bot
 * — real browsers always send one.
 *
 * Platform names must only ever match their *crawler* tokens, never the bare
 * platform name: the LinkedIn, X/Twitter, Telegram and Facebook in-app
 * browsers are real buyers ("… [LinkedInApp]/9.29", "TwitterAndroid",
 * "Telegram-Android") and a bare `linkedin|twitter|telegram` pattern used to
 * throw every one of them away. The generic `bot` token already covers
 * LinkedInBot, Twitterbot, TelegramBot, Discordbot and Slackbot.
 */

const BOT_UA_PATTERN = new RegExp(
  [
    // generic crawler vocabulary
    "bot\\b", "bot/", "bot-", "crawl", "spider", "slurp", "scrapy",
    // headless + audit tooling
    "headless", "lighthouse", "pagespeed", "prerender", "phantomjs", "puppeteer", "playwright",
    // link-preview fetchers (crawler tokens only — see note above)
    "preview", "facebookexternalhit", "facebookcatalog", "^whatsapp/", "slack-imgproxy",
    "embedly", "quora link preview", "vkshare", "bitlybot", "iframely", "outbrain",
    // HTTP libraries / CLIs
    "curl/", "wget/", "python-requests", "python-urllib", "aiohttp", "httpx", "axios/",
    "go-http-client", "okhttp", "java/", "libwww", "node-fetch", "undici",
  ].join("|"),
  "i"
);

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent || userAgent.trim() === "") return true;
  // CUBOT is an Android phone brand ("… CUBOT X30 …"), not a crawler.
  return BOT_UA_PATTERN.test(userAgent.trim().replace(/cubot/gi, ""));
}
