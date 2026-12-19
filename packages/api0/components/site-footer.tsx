export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="socials">
        <a href="https://x.com/blew" target="_blank" rel="noreferrer" aria-label="Blew on X"><span>𝕏</span></a>
        <a href="https://github.com/blew" target="_blank" rel="noreferrer" aria-label="Blew on GitHub"><span className="github-mark">GH</span></a>
        <a href="https://discord.com/invite/blew" target="_blank" rel="noreferrer" aria-label="Blew on Discord">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20.317 4.492c-1.53-.742-3.247-1.3-5.085-1.564a.05.05 0 0 0-.052.025c-.221.387-.467.896-.639 1.298a18.666 18.666 0 0 0-5.487 0c-.172-.402-.419-.911-.64-1.298a.052.052 0 0 0-.052-.025c-1.838.264-3.555.822-5.085 1.564a.05.05 0 0 0-.024.045c-.326 4.87.278 9.677 3.228 13.59a.06.06 0 0 0 .052.028c1.2.473 2.359.922 3.546 1.255a.05.05 0 0 0 .054-.019c.225-.31.425-.645.607-1.002a.05.05 0 0 0-.028-.07c-.77-.243-1.501-.566-2.21-.923a.05.05 0 0 1-.005-.083c.149-.112.297-.229.437-.343a.05.05 0 0 1 .052-.007c4.642 2.122 9.67 2.122 14.275 0a.05.05 0 0 1 .053.007c.14.114.288.231.437.343a.05.05 0 0 1-.004.083c-.709.357-1.44.68-2.21.923a.05.05 0 0 0-.028.07c.182.357.382.692.607 1.002a.05.05 0 0 0 .054.019c1.187-.333 2.346-.782 3.546-1.255a.06.06 0 0 0 .052-.028c2.95-3.913 4.555-8.72 3.229-13.59a.05.05 0 0 0-.024-.045zM8.02 15.33c-1.183 0-2.157-.967-2.157-2.156 0-1.193.974-2.157 2.157-2.157 1.183 0 2.158.964 2.157 2.157 0 1.19-.974 2.156-2.157 2.156zm7.975 0c-1.183 0-2.157-.967-2.157-2.156 0-1.193.974-2.157 2.157-2.157 1.183 0 2.158.964 2.157 2.157 0 1.19-.974 2.156-2.157 2.156z" /></svg>
        </a>
      </div>
      <span>© {new Date().getFullYear()} Blew. All rights reserved.</span>
      <div className="legal"><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/status">Status</a><a href="mailto:hello@blew.example">Contact</a></div>
    </footer>
  )
}
