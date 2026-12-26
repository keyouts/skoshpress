'use strict';
// Resource Boundaries
const {resolve,sep} = require('node:path');
const APP_CSP = "default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self'; style-src-attr 'none'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'; media-src 'none'; manifest-src 'none'";
const APP_CSP_HEADER = APP_CSP+"; frame-ancestors 'none'";
const STANDALONE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; script-src 'none'";
const PRINT_CSP = "frame-ancestors 'none'; default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'";
const RESOURCE_TYPES = Object.freeze({
  '/src/index.html':'text/html; charset=utf-8',
  '/src/styles.css':'text/css; charset=utf-8',
  '/src/interface.css':'text/css; charset=utf-8',
  '/src/motion.css':'text/css; charset=utf-8',
  '/lib/display-type.js':'text/javascript; charset=utf-8',
  '/lib/display-curve.js':'text/javascript; charset=utf-8',
  '/lib/editor-display-type.js':'text/javascript; charset=utf-8',
  '/lib/publication-wall.js':'text/javascript; charset=utf-8',
  '/lib/publication-themes.js':'text/javascript; charset=utf-8',
  '/lib/editor-themes.js':'text/javascript; charset=utf-8',
  '/lib/editor-wall.js':'text/javascript; charset=utf-8',
  '/src/app.js':'text/javascript; charset=utf-8',
  '/lib/project-workspace.js':'text/javascript; charset=utf-8',
  '/lib/editor-workspace.js':'text/javascript; charset=utf-8',
  '/lib/type-workbench.js':'text/javascript; charset=utf-8',
  '/lib/generated-font-check.js':'text/javascript; charset=utf-8',
  '/lib/editor-interface.js':'text/javascript; charset=utf-8',
  '/lib/zine-layout.js':'text/javascript; charset=utf-8',
  '/lib/typesetting.js':'text/javascript; charset=utf-8',
  '/lib/editor-typesetting.js':'text/javascript; charset=utf-8',
  '/lib/artwork-effects.js':'text/javascript; charset=utf-8',
  '/lib/risograph.js':'text/javascript; charset=utf-8',
  '/lib/editor-risograph.js':'text/javascript; charset=utf-8',
  '/lib/physical-proof.js':'text/javascript; charset=utf-8',
  '/lib/editor-artwork.js':'text/javascript; charset=utf-8',
  '/lib/collage.js':'text/javascript; charset=utf-8',
  '/lib/editor-mask.js':'text/javascript; charset=utf-8',
  '/lib/editor-collage.js':'text/javascript; charset=utf-8',
  '/lib/editor-proof.js':'text/javascript; charset=utf-8',
  '/lib/editor-zines.js':'text/javascript; charset=utf-8',
  '/lib/editor-images.js':'text/javascript; charset=utf-8',
  '/lib/composition-styles.js':'text/javascript; charset=utf-8',
  '/lib/editor-style-inspector.js':'text/javascript; charset=utf-8',
  '/lib/editor-quick-styles.js':'text/javascript; charset=utf-8',
  '/lib/editor-composition-styles.js':'text/javascript; charset=utf-8',
  '/lib/editor-text.js':'text/javascript; charset=utf-8',
  '/lib/editor-history.js':'text/javascript; charset=utf-8',
  '/lib/editor-recovery.js':'text/javascript; charset=utf-8',
  '/lib/publication-layout.js':'text/javascript; charset=utf-8',
  '/lib/page-objects.js':'text/javascript; charset=utf-8',
  '/lib/table-editor.js':'text/javascript; charset=utf-8',
  '/lib/editor-stage.js':'text/javascript; charset=utf-8',
  '/lib/preflight.js':'text/javascript; charset=utf-8',
  '/lib/booklet.js':'text/javascript; charset=utf-8',
  '/lib/units.js':'text/javascript; charset=utf-8',
  '/lib/revisions.js':'text/javascript; charset=utf-8',
  '/lib/editor-typography.js':'text/javascript; charset=utf-8',
  '/lib/editor-ribbon.js':'text/javascript; charset=utf-8',
  '/lib/editor-parents.js':'text/javascript; charset=utf-8',
  '/lib/editor-revisions.js':'text/javascript; charset=utf-8',
  '/lib/editor-exports.js':'text/javascript; charset=utf-8',
  '/lib/editor-preflight.js':'text/javascript; charset=utf-8',
  '/lib/editor-print.js':'text/javascript; charset=utf-8',
  '/lib/editor-genealogy.js':'text/javascript; charset=utf-8',
  '/lib/contour-wrap.js':'text/javascript; charset=utf-8',
  '/lib/chapter-openings.js':'text/javascript; charset=utf-8',
  '/lib/chapter-composition.js':'text/javascript; charset=utf-8',
  '/lib/editor-chapters.js':'text/javascript; charset=utf-8',
  '/lib/book-design.js':'text/javascript; charset=utf-8',
  '/lib/story-flow.js':'text/javascript; charset=utf-8',
  '/lib/layout-enhancements.js':'text/javascript; charset=utf-8',
  '/lib/pixel-font.js':'text/javascript; charset=utf-8',
  '/lib/vector-font.js':'text/javascript; charset=utf-8',
  '/lib/spacing-studio.js':'text/javascript; charset=utf-8',
  '/lib/svg-glyph.js':'text/javascript; charset=utf-8',
  '/lib/type-workspace.js':'text/javascript; charset=utf-8',
  '/lib/toolbar-customization.js':'text/javascript; charset=utf-8',
  '/lib/glyph-tools.js':'text/javascript; charset=utf-8',
  '/lib/lettering-ink.js':'text/javascript; charset=utf-8',
  '/lib/outline-operations.js':'text/javascript; charset=utf-8',
  '/lib/font-variations.js':'text/javascript; charset=utf-8',
  '/lib/glyph-components.js':'text/javascript; charset=utf-8',
  '/lib/font-integrity.js':'text/javascript; charset=utf-8',
  '/lib/master-compatibility.js':'text/javascript; charset=utf-8',
  '/lib/type-specimen.js':'text/javascript; charset=utf-8',
  '/lib/print-lab.js':'text/javascript; charset=utf-8',
  '/assets/icon-32.png':'image/png'
});
// Print Validation
const PRINT_ELEMENTS=new Set('html head meta title style body div p h1 h2 h3 strong b em i u s br ul ol li span sup sub small hr img table thead tbody tfoot tr th td a'.split(' '));
function safePrintMarkup(markup) {
  if (typeof markup !== 'string' || markup.includes('\u0000') || markup.includes('<!--')) return false;
  if(/<\s*\/?\s*(?:script|iframe|object|embed|webview|link|base|form|svg|math)\b/i.test(markup))return false;
  const tags=[];const token=/<(?:[^<>"']|"[^"]*"|'[^']*')*>/y;let start=markup.indexOf('<');
  while(start!==-1){token.lastIndex=start;const match=token.exec(markup);if(!match)return false;tags.push(match[0]);start=markup.indexOf('<',token.lastIndex);}
  for(const tag of tags){
    if(/^<\s*\/?\s*(?:script|iframe|object|embed|webview|link|base|form|svg|math|input|textarea|button|select|video|audio)\b/i.test(tag))return false;
    const opening=/^<\s*([a-z][\w-]*)/i.exec(tag);if(!opening)continue;
    if(!PRINT_ELEMENTS.has(opening[1].toLowerCase()))return false;
    const attributes=tag.slice(opening[0].length,-1);const attr=/\s*([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gy;let at=0;
    while(at<attributes.length){if(/^\s*\/?\s*$/.test(attributes.slice(at)))break;attr.lastIndex=at;const m=attr.exec(attributes);if(!m||attr.lastIndex===at)return false;at=attr.lastIndex;const key=m[1].toLowerCase(),value=m[2]??m[3]??m[4]??'';
      if(!/^(?:class|id|lang|dir|charset|name|content|http-equiv|style|src|href|alt|role|scope|rowspan|colspan|title|aria-[a-z-]+|data-[a-z-]+)$/.test(key))return false;
      if(key==='src'&&!/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return false;
      if(key==='href'&&!/^#[a-z0-9_-]+$/i.test(value))return false;
      if(key==='style'&&(/@import\b|\burl\s*\(|image-set\s*\(|\\|\/\*|&#|&[a-z]+;/i.test(value.replace(/&quot;|&#39;/g,''))))return false;
      if(key==='http-equiv'&&value.toLowerCase()!=='content-security-policy')return false;
    }
  }
  for(const style of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)){
    const css=style[1].replace(/url\("data:font\/(?:ttf|otf|woff2?);base64,[A-Za-z0-9+/]+={0,2}"\)/g,'');
    if(/@import\b|\burl\s*\(|image-set\s*\(|\\|\/\*/i.test(css))return false;
  }
  return true;
}
function safeStandaloneHtml(markup) {
  if(typeof markup!=='string' || !markup.startsWith('<!doctype html>') || !safePrintMarkup(markup))return false;
  const head=/^<!doctype html><html(?: lang="[A-Za-z0-9-]{1,35}")?><head>(?:<meta charset="utf-8">)?/.exec(markup);
  return Boolean(head && markup.startsWith(`<meta http-equiv="Content-Security-Policy" content="${STANDALONE_CSP}">`,head[0].length));
}
const isReadRequest=request=>Boolean(request && (request.method==='GET' || request.method==='HEAD'));
function resourcePath(projectRoot, requestedUrl) {
  let url;
  try {url = new URL(requestedUrl);} catch {return null;}
  if(url.protocol !== 'skosh:' || url.hostname !== 'app' || url.search || url.hash || url.username || url.password || url.port)return null;
  if(!Object.hasOwn(RESOURCE_TYPES,url.pathname))return null;
  const root=resolve(projectRoot);
  const target=resolve(root,'.'+url.pathname);
  return target.startsWith(root+sep)?{target,mime:RESOURCE_TYPES[url.pathname]}:null;
}
const responseHeaders=(mime,csp)=>Object.freeze({
  'content-type':mime,
  'content-security-policy':csp,
  'x-content-type-options':'nosniff',
  'cross-origin-resource-policy':'same-origin',
  'cache-control':'no-store'
});
module.exports={APP_CSP,APP_CSP_HEADER,PRINT_CSP,RESOURCE_TYPES,isReadRequest,resourcePath,responseHeaders,safePrintMarkup,safeStandaloneHtml,STANDALONE_CSP};
