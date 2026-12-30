export function Footer() {
  return <footer className="service-footer" id="contact">
    <div className="service-footer-inner">
      <div>
        <div className="footer-brand">BriefReady</div>
        <p>Client brief analysis and review services.</p>
      </div>
      <address className="footer-contact">
        <strong>Sarthak Mahale</strong>
        <a href="mailto:sdmahale900@gmail.com">sdmahale900@gmail.com</a>
        <a href="tel:+919359713461">9359713461</a>
      </address>
    </div>
    <div className="footer-bottom">© {new Date().getFullYear()} BriefReady</div>
  </footer>
}
