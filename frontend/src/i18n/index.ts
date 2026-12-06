import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";

localStorage.setItem("sevaconnect_lang", "en");

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en }
  },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false }
});

export default i18n;
