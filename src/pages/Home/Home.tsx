'use client';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import {
  INSTAGRAM_HIGHLIGHT_ID_REGEX,
  INSTAGRAM_HIGHLIGHTSPAGE_REGEX,
  INSTAGRAM_POSTPAGE_REGEX,
  INSTAGRAM_REELSPAGE_REGEX,
  INSTAGRAM_USERNAME_REGEX_FOR_STORIES,
} from '@/constants/regexes';

import { useCopyToClipboard } from '@/hooks';

import IconX from '@/assets/icons/icon-x.svg';

import Button from '@/components/Buttton/Button';
import Gallery from '@/components/Galllery/Gallery';
import HowToUse from '@/components/HowToUse';
import Input from '@/components/Input';
import Tab from '@/components/Tab';
import TextArea from '@/components/TextArea';

import styles from './Home.module.scss';

import parseInstagramData from '@/utils/parse-instagram-data';

const Home: React.FC = () => {
  const { isCopied, copyToClipboard } = useCopyToClipboard();

  const [url, setUrl] = useState('');
  const [prevUrl, setPrevUrl] = useState<any>(null);

  const [generatedUrl, setGeneratedUrl] = useState('');
  const [jsonInput, setJsonInput] = useState('');
  const [processedData, setProcessedData] = useState<any>(null);

  // For LocalStorage
  const [generatedUrls, setGeneratedUrls] = useState<any>([]);

  const handleSaveLocalStorage = ({ url, page, username }: { url: string; page: string; username: string }) => {
    const isUrlExists = generatedUrls.some((item: any) => item.url === url);

    if (!isUrlExists) {
      const updatedGeneratedUrls = [
        ...generatedUrls,
        {
          url,
          page,
          username,
        },
      ];
      setGeneratedUrls(updatedGeneratedUrls);
      localStorage.setItem('generatedUrls', JSON.stringify(updatedGeneratedUrls));
    }
  };

  const handleGenerateUrl = () => {
    setPrevUrl(url);

    // Accepts full URLs and protocol-less URLs (instagram.com/p/<shortcode>).
    const input = url.trim();

    if (!input) {
      toast.error('Please provide a URL');
      return;
    }

    if (url === prevUrl) {
      toast.error('The URL cannot be the same as the previous one');
      return;
    }

    // Drop the previous link so an invalid input never leaves a stale one behind.
    setGeneratedUrl('');

    let urlObj: URL;
    try {
      if (/^https?:\/\//.test(input)) {
        urlObj = new URL(input);
      } else if (input.includes('instagram.com')) {
        urlObj = new URL(`https://${input}`);
      } else {
        toast.error('Invalid URL. Must be an Instagram URL.');
        return;
      }
    } catch {
      toast.error('Invalid URL format');
      return;
    }

    if (!/(^|\.)instagram\.com$/.test(urlObj.hostname)) {
      toast.error('Invalid URL. Must be an Instagram URL.');
      return;
    }

    urlObj.hostname = 'www.instagram.com';
    urlObj.search = '';
    urlObj.hash = '';

    // Every supported page embeds its data in the page source, so the user opens
    // `view-source:<url>` and pastes the whole source back.
    const viewSourceUrl = `view-source:${urlObj.href}`;
    let finalUrl;

    if (urlObj.href.includes(`${INSTAGRAM_POSTPAGE_REGEX}`)) {
      if (/\/p\/[^/]+/.test(urlObj.pathname)) {
        finalUrl = viewSourceUrl;
      }
    } else if (urlObj.href.includes(`${INSTAGRAM_REELSPAGE_REGEX}`)) {
      if (/\/reel\/[^/]+/.test(urlObj.pathname)) {
        finalUrl = viewSourceUrl;
      }
    } else if (INSTAGRAM_HIGHLIGHTSPAGE_REGEX.test(urlObj.href)) {
      if (INSTAGRAM_HIGHLIGHT_ID_REGEX.test(urlObj.href)) {
        finalUrl = viewSourceUrl;
      }
    } else if (INSTAGRAM_USERNAME_REGEX_FOR_STORIES.test(urlObj.href)) {
      const username = urlObj.href.match(INSTAGRAM_USERNAME_REGEX_FOR_STORIES)?.[1];

      if (username) {
        finalUrl = viewSourceUrl;
        handleSaveLocalStorage({ page: 'Stories', url: finalUrl, username });
      }
    }

    if (finalUrl) {
      setGeneratedUrl(finalUrl);
    } else {
      toast.error('Unsupported Instagram URL. Use a story, highlight, reels or post url.');
    }
  };

  const handleJsonPaste = (event: React.ChangeEvent<HTMLInputElement>) => {
    setJsonInput(event.target.value);
    setProcessedData(event.target.value);
  };

  const handleDeleteItem = (url: string) => {
    const updatedGeneratedUrls = generatedUrls.filter((item: any) => item.url !== url);
    setGeneratedUrls(updatedGeneratedUrls);
    localStorage.setItem('generatedUrls', JSON.stringify(updatedGeneratedUrls));
  };

  useEffect(() => {
    if (isCopied) {
      toast.success('Copied');
    }
  }, [isCopied]);

  useEffect(() => {
    const storedGeneratedUrls = localStorage.getItem('generatedUrls');
    if (storedGeneratedUrls) {
      setGeneratedUrls(JSON.parse(storedGeneratedUrls));
    }
  }, []);

  if (processedData) {
    const parsedData = parseInstagramData(processedData);
    if (!parsedData) {
      toast.error('Invalid data. Paste the JSON or the full page source (view-source) of the Instagram page.');
      return null;
    }

    // Instagram Post JSON (GraphQL) special handling
    if (parsedData?.data?.xdt_shortcode_media) {
      // Wrap post data in a structure compatible with Gallery
      return <Gallery result={{ items: [parsedData.data.xdt_shortcode_media] }} />;
    }

    // Instagram Web Post JSON (xdt_api__v1__media__shortcode__web_info) special handling
    if (parsedData?.data?.xdt_api__v1__media__shortcode__web_info?.items) {
      return (
        <Gallery
          result={{
            items: parsedData.data.xdt_api__v1__media__shortcode__web_info.items,
          }}
        />
      );
    }

    if (parsedData?.data?.xdt_api__v1__feed__reels_media?.reels_media) {
      const reels: { items?: unknown[] }[] = parsedData.data.xdt_api__v1__feed__reels_media.reels_media;
      const items = reels.flatMap((reel) => reel.items ?? []);
      if (items.length === 0) {
        return (
          <div className="container">This account has no active stories right now (or you can&apos;t view them).</div>
        );
      }
      return <Gallery result={{ items }} />;
    }

    const hdProfilePicUrl: string | undefined = parsedData?.data?.user?.hd_profile_pic_url_info?.url;
    if (hdProfilePicUrl) {
      return (
        <Gallery result={{ items: [{ media_type: 1, image_versions2: { candidates: [{ url: hdProfilePicUrl }] } }] }} />
      );
    }

    // Instagram Profile Posts JSON (GraphQL) special handling
    if (parsedData?.data?.xdt_api__v1__feed__user_timeline_graphql_connection?.edges) {
      const edges = parsedData.data.xdt_api__v1__feed__user_timeline_graphql_connection.edges;
      const items = edges.map((edge: any) => edge.node);
      // end_cursor değerini al
      const endCursor = parsedData.data.xdt_api__v1__feed__user_timeline_graphql_connection.page_info?.end_cursor;
      const usernameForPosts =
        parsedData.data.xdt_api__v1__feed__user_timeline_graphql_connection.edges?.[0]?.node.user.username;

      return <Gallery result={{ items }} endCursor={endCursor} username={usernameForPosts} />;
    }

    // Default: pass as is
    return <Gallery result={parsedData} />;
  }

  return (
    <div className="container">
      <h2>Instagram Media Downloader</h2>

      <Tab>
        <Tab.Content tab="Story, Highlights, Reels and Post">
          <div className={styles.description}>Please enter Instagram story, highlight, reels or post url</div>
          <Input
            placeholder="Enter URL"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
            }}
            onBlur={handleGenerateUrl}
          />

          {generatedUrls && (
            <details className={styles.recentItemsContainer}>
              <summary className={styles.recentItemsSummary}>Recent Items</summary>
              {Array.from(new Set(generatedUrls.map((item: any) => item.page))).map((category, categoryIndex) => {
                const categoryItems = generatedUrls.filter((item: any) => item.page === category);

                return (
                  <div key={categoryIndex} className={styles.categoryContainer}>
                    <h3 className={styles.categoryTitle}>{category as string}</h3>
                    <div className={styles.localStorageItems}>
                      {categoryItems.map((item: any, itemIndex: number) => (
                        <div key={itemIndex} className={styles.itemContainer}>
                          <Button variant="primary" onClick={() => copyToClipboard(item.url)}>
                            {item.username}
                          </Button>
                          <div onClick={() => handleDeleteItem(item.url)}>
                            <IconX className={styles.deleteIcon} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </details>
          )}

          <div className={styles.description}>
            Copy the generated link and paste it into the address bar of a new tab. Then select all (Ctrl/⌘ + A) and
            copy the page source (or the JSON output)
          </div>
          <Input
            placeholder="Generated URL"
            value={generatedUrl}
            disabled={!generatedUrl}
            readOnly
            onCopy={() => {
              copyToClipboard(generatedUrl);
            }}
          />

          <div className={styles.description}>
            Paste the page source or JSON data into the input below. You will then be redirected to result page 🎉
          </div>
          <TextArea
            placeholder="Paste Page Source or JSON Data"
            onChange={handleJsonPaste}
            value={jsonInput}
            onFileUpload={(content) => {
              setJsonInput(content);
              setProcessedData(content);
            }}
          />

          <HowToUse />
        </Tab.Content>
      </Tab>
    </div>
  );
};

export default Home;
