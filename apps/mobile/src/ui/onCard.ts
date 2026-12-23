// Does this part stand on a card or a sheet, or straight on the page? A grey chip can't be seen on the
// page's own grey, so there it is white (Designs/Claim Step 1).
import { createContext, useContext } from 'react';

const OnCard = createContext(false);
export const OnCardProvider = OnCard.Provider;
export const useOnCard = () => useContext(OnCard);
