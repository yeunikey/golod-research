import "@fontsource-variable/manrope";
import "@fontsource-variable/noto-sans";
import "./style.css";
import "./presentation.css";
import "./motion.css";
export const metadata = { title: "Ашаршылық • Исторический атлас" };
export default function Layout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
