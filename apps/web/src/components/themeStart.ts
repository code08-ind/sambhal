/**
 * Runs before the page is drawn (Html), so a chosen theme never flashes the other one first. Also marks a
 * page opened from the app (?from=app), and the ones after it in the same tab: globals.css then leaves out
 * the ways to the prices and the log-in, which Google Play doesn't allow an app to lead to.
 */
export const THEME_START = `try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}try{var a=/[?&]from=app(&|$)/.test(location.search);if(a)document.documentElement.dataset.from='app';if(a)sessionStorage.setItem('from','app');else if(sessionStorage.getItem('from')==='app')document.documentElement.dataset.from='app'}catch(e){}`;
