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
  '/src/app.js':'text/javascript; charset=utf-8',
  '/lib/project-workspace.js':'text/javascript; charset=utf-8',
  '/lib/editor-workspace.js':'text/javascript; charset=utf-8',
  '/lib/type-workbench.js':'text/javascript; charset=utf-8',
  '/lib/generated-font-check.js':'text/javascript; charset=utf-8',
  '/lib/editor-interface.js':'text/javascript; charset=utf-8',
  '/lib/editor-images.js':'text/javascript; charset=utf-8',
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
function safePrintMarkup(markup) {
  if (typeof markup !== 'string') return false;
  if(/<\s*\/?\s*(?:script|iframe|object|embed|webview|link|base|form|svg|math)\b/i.test(markup))return false;
  const tags=markup.match(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g)||[];
  for(const tag of tags){
    if(/^<\s*\/?\s*(?:script|iframe|object|embed|webview|link|base|form|svg|math|input|textarea|button|select|video|audio)\b/i.test(tag))return false;
    const opening=/^<\s*([a-z][\w-]*)/i.exec(tag);if(!opening)continue;
    const attributes=tag.slice(opening[0].length,-1);const attr=/\s*([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gy;let at=0;
    while(at<attributes.length){if(/^\s*\/?\s*$/.test(attributes.slice(at)))break;attr.lastIndex=at;const m=attr.exec(attributes);if(!m||attr.lastIndex===at)return false;at=attr.lastIndex;const key=m[1].toLowerCase(),value=m[2]??m[3]??m[4]??'';
      if(/^on[a-z]/.test(key)||['srcdoc','action','formaction','xlink:href','srcset','background'].includes(key))return false;
      if(key==='src'&&!/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return false;
      if(key==='href'&&!/^#[a-z0-9_-]+$/i.test(value))return false;
      if(key==='style'&&(/@import\b|\burl\s*\(/i.test(value)||value.includes('\\')))return false;
      if(key==='http-equiv'&&value.toLowerCase()!=='content-security-policy')return false;
    }
  }
  for(const style of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi))if(/@import\b|\burl\s*\(\s*['"]?\s*(?:https?|file|javascript):/i.test(style[1]))return false;
  return true;
}
function safeStandaloneHtml(markup) {
  if(typeof markup!=='string' || !markup.startsWith('<!doctype html>') || !safePrintMarkup(markup))return false;
  return markup.includes(`<meta http-equiv="Content-Security-Policy" content="${STANDALONE_CSP}">`);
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
