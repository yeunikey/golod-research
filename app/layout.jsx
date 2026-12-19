import "./style.css";
import "./presentation.css";
export const metadata = { title: "Ашаршылық • Исторический атлас" };
export default function Layout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
