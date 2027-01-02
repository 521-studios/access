// For the top of <head>, written into the page: it puts the choice on <html> before anything is drawn.
// Only 'dark' and 'light' count. Which environment it is comes from the address, as in theme.js.
// It's one line, the same everywhere, so a content security policy can allow it by its hash, which is in
// the README. After a change, the test gives the new one.
export const THEME_SCRIPT = String.raw`(function(){try{var h=location.hostname,e=/(^|\.)staging\.521studios\.com$/.test(h)?'staging':/(^|\.)521studios\.com$/.test(h)?'production':'local',c=document.cookie.match('(?:^|; )theme-'+e+'=(dark|light)(?:;|$)');if(c)document.documentElement.setAttribute('data-theme',c[1])}catch(x){}})()`

// The same as a Vite plugin, for the built page and the development server.
export const themeHead = { name: '521-theme-head', transformIndexHtml: () => [{ tag: 'script', children: THEME_SCRIPT, injectTo: 'head-prepend' }] }
