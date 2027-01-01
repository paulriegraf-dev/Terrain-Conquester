/** Musik wird beim Bauen als data:-URL eingebettet (esbuild-Loader „dataurl“). */
declare module '*.mp3' {
  const url: string;
  export default url;
}

/** Pixel-Grafiken (PixelLab/Aseprite) – beim Bauen als data:-URL eingebettet. */
declare module '*.png' {
  const url: string;
  export default url;
}

/** HD-2D-Grafik (05.11.): verlustfrei als WebP (kleiner als PNG), ebenfalls als data:-URL eingebettet. */
declare module '*.webp' {
  const url: string;
  export default url;
}

/** Schriften für das Bauplan-Menü (eigener Rahmen) – als data:-URL eingebettet. */
declare module '*.woff2' {
  const url: string;
  export default url;
}

/** Vorlage des Bauplan-Menüs als Text. */
declare module '*.html' {
  const text: string;
  export default text;
}
