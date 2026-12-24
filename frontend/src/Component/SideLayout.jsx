import './SideLayout.css';

/* Page frame for Admin and Staff pages: their sidebar (navbar) plus the page content. */
const SideLayout = ({ navbar, tinted = false, children }) => (
  <div className={`side-layout${tinted ? ' side-layout--tinted' : ''}`}>
    {navbar}
    <main className="side-layout__main">{children}</main>
  </div>
);

export default SideLayout;
