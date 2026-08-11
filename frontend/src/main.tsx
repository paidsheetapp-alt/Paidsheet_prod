import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

// Hide the native splash as soon as the web layer has mounted. No-op on web.
import("@capacitor/splash-screen")
  .then(({ SplashScreen }) => SplashScreen.hide())
  .catch(() => {});
