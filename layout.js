import './globals.css';
export const metadata = { title: 'Football Killer – Last Man Standing' };
export default function Layout({ children }) {
  return (<html lang="en"><body>
    <header><a href="/"><h1>FOOTBALL <span>KILLER</span></h1></a><div className="sub">LAST MAN STANDING</div>
      <nav><a href="/register">Register</a><a href="/pick">Submit pick</a></nav></header>
    <main>{children}</main>
    <footer>Independent fan competition – not affiliated with or endorsed by the Premier League.</footer>
  </body></html>);
}
