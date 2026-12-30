import type { AppProps } from "next/app";
import Head from "next/head";
import "@/styles/globals.css";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <meta name="theme-color" content="#09090b" />
        <meta property="og:site_name" content="Argus" />
        <meta property="og:image" content="/sharedlink.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="/sharedlink.png" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}