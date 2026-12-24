/** Runs before the page is drawn (Html), so a chosen theme never flashes the other one first */
export const THEME_START = `try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`;
