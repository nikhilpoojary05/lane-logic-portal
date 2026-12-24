
/* Site footer and "back to top" button shared by the public and user pages. */
const Footer = () => (
  <>
    <div className="container-fluid py-4" style={{ background: '#000000' }}>
      <div className="container">
        <div className="row">
          <div className="col-md-6 text-center text-md-start mb-3 mb-md-0">
            © <span className="border-bottom">Traffic 2025</span>, All Right Reserved.
          </div>
          <div className="col-md-6 text-center text-md-end">
            Designed By <span className="border-bottom">Team Agnes</span>
          </div>
        </div>
      </div>
    </div>

    <button
      type="button"
      className="btn btn-lg btn-primary btn-lg-square rounded-circle back-to-top"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <i className="bi bi-arrow-up" />
    </button>
  </>
);

export default Footer;
