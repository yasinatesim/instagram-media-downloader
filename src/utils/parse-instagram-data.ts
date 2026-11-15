type InstagramPageData = {
  xdt_api__v1__media__shortcode__web_info?: { items?: unknown[] };
  xig_fetch_media?: unknown;
  xdt_api__v1__clips__home__connection_v2?: { edges?: { node?: { media?: { code?: string } } }[] };
  xdt_api__v1__feed__reels_media?: { reels_media?: unknown[] };
  xdt_api__v1__feed__reels_media__connection?: { edges?: { node?: unknown }[] };
};

const JSON_SCRIPT_REGEX = /<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g;
const CANONICAL_SHORTCODE_REGEX = /<link rel="canonical" href="https:\/\/www\.instagram\.com\/(?:p|reels?)\/([^/"]+)/;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const collectPageData = (node: unknown, out: Record<string, unknown>) => {
  if (!isObject(node)) return;

  const bbox = node.__bbox;
  if (isObject(bbox) && isObject(bbox.result) && isObject(bbox.result.data)) {
    Object.assign(out, bbox.result.data);
  }

  Object.values(node).forEach((child) => collectPageData(child, out));
};

const parseInstagramPageSource = (html: string) => {
  const collected: Record<string, unknown> = {};

  Array.from(html.matchAll(JSON_SCRIPT_REGEX), (match) => match[1]).forEach((content) => {
    if (!content.includes('RelayPrefetchedStreamCache')) return;
    try {
      collectPageData(JSON.parse(content), collected);
    } catch {
      console.warn('Failed to parse JSON script content from Instagram page source');
    }
  });

  const pageData = collected as InstagramPageData;

  // Post (/p/<shortcode>/)
  if (pageData.xdt_api__v1__media__shortcode__web_info?.items) {
    return { data: { xdt_api__v1__media__shortcode__web_info: pageData.xdt_api__v1__media__shortcode__web_info } };
  }

  // Reel (/reel/<shortcode>/): xig_fetch_media is the opened reel; the clips feed
  const shortcode = html.match(CANONICAL_SHORTCODE_REGEX)?.[1];
  const reel =
    pageData.xig_fetch_media ??
    pageData.xdt_api__v1__clips__home__connection_v2?.edges
      ?.map((edge) => edge.node?.media)
      .find((media) => media?.code === shortcode);
  if (reel) {
    return { data: { xdt_api__v1__media__shortcode__web_info: { items: [reel] } } };
  }

  // Stories (/stories/<username>/)
  if (pageData.xdt_api__v1__feed__reels_media?.reels_media) {
    return { data: { xdt_api__v1__feed__reels_media: pageData.xdt_api__v1__feed__reels_media } };
  }

  // Highlights (/stories/highlights/<id>/)
  if (pageData.xdt_api__v1__feed__reels_media__connection?.edges) {
    const reelsMedia = pageData.xdt_api__v1__feed__reels_media__connection.edges.map((edge) => edge.node);
    return { data: { xdt_api__v1__feed__reels_media: { reels_media: reelsMedia } } };
  }

  return null;
};


const parseInstagramData = (input: string) => {
  const trimmed = input.trim();

  if (trimmed.startsWith('<')) {
    return parseInstagramPageSource(trimmed);
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    console.warn('Failed to parse JSON content');
    return null;
  }
};

export default parseInstagramData;
