import type { Metadata, Viewport } from "next";
import {installPromptBootstrap} from '../src/lib/app-install';
import "./globals.css";
import "./calendar-search.css";
import "./responsive.css";
import "./ui-refinements.css";
import "./ticket-workspace.css";
import "./site-areas.css";
import "./sales-questionnaire.css";
import "../src/components/record-lists.css";

export const metadata: Metadata = { title: "Poodle Me In", description: "Multi-tenant grooming salon management platform", appleWebApp: {capable:true,title:"Poodle Me In",statusBarStyle:"default"}, icons:{icon:[{url:"/favicon.ico",sizes:"16x16 32x32 48x48"},{url:"/icons/poodlemein-32.png",sizes:"32x32",type:"image/png"}],apple:"/icons/poodlemein-180.png"} };

export const viewport: Viewport = {width:"device-width",initialScale:1,themeColor:"#17354d"};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><head>
    <script id="groompro-install-capture" dangerouslySetInnerHTML={{__html:installPromptBootstrap}}/>
    <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials"/>
  </head><body>{children}</body></html>;
}
