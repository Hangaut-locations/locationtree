import {
  createContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { type CurrencyCode, refreshRates } from "../../lib/currency";
import {
  applyLanguage,
  getSavedLanguage,
  initLanguage,
} from "../../lib/language";
import { loadState, saveState } from "../../lib/storage";

interface IAppProvider {
  children: ReactNode;
}

interface IAppContext {
  isAuthModal: boolean;
  setIsAuthModal: Dispatch<SetStateAction<boolean>>;
  isSideMenu: boolean;
  setIsSideMenu: Dispatch<SetStateAction<boolean>>;
  isCurrencyModal: boolean;
  setIsCurrencyModal: Dispatch<SetStateAction<boolean>>;
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  isLanguageModal: boolean;
  setIsLanguageModal: Dispatch<SetStateAction<boolean>>;
  language: string;
  setLanguage: (code: string) => void;
}

export const AppContext = createContext<IAppContext | undefined>(undefined);

const AppProvider = ({ children }: IAppProvider) => {
  const [isAuthModal, setIsAuthModal] = useState(false);
  const [isSideMenu, setIsSideMenu] = useState(false);
  const [isCurrencyModal, setIsCurrencyModal] = useState(false);
  const [currency, setCurrencyState] = useState<CurrencyCode>(() =>
    loadState<CurrencyCode>("currency", "USD"),
  );
  const [isLanguageModal, setIsLanguageModal] = useState(false);
  const [language, setLanguageState] = useState<string>(() => getSavedLanguage());

  const [, setRatesVersion] = useState(0);

  useEffect(() => {
    refreshRates().then((changed) => {
      if (changed) setRatesVersion((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    initLanguage(language);
  }, []);

  const setCurrency = (code: CurrencyCode) => {
    setCurrencyState(code);
    saveState("currency", code);
  };

  const setLanguage = (code: string) => {
    setLanguageState(code);
    applyLanguage(code);
  };

  const values: IAppContext = {
    isAuthModal,
    setIsAuthModal,
    isSideMenu,
    setIsSideMenu,
    isCurrencyModal,
    setIsCurrencyModal,
    currency,
    setCurrency,
    isLanguageModal,
    setIsLanguageModal,
    language,
    setLanguage,
  };

  return <AppContext.Provider value={values}>{children}</AppContext.Provider>;
};

export default AppProvider;
