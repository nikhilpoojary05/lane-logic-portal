import UserHeader from "../../Component/UserHeader";
import Footer from '../../Component/Footer';
import { Link } from 'react-router-dom';

function About() {
  return (
<div>
<UserHeader />
  {/* Page Header Start */}
  <div className="container-fluid page-header py-5 mb-5">
    <div className="container py-5">
      <h1 className="display-3 text-white mb-3 animated slideInDown">About Us</h1>
      <nav aria-label="breadcrumb animated slideInDown">
        <ol className="breadcrumb">
          <li className="breadcrumb-item"><Link className="text-white" to="/Home">Home</Link></li>
          <li className="breadcrumb-item text-white active" aria-current="page">About</li>
        </ol>
      </nav>
    </div>
  </div>
  {/* Page Header End */}


      {/* About Start */}
      <div className="container-fluid bg-light overflow-hidden my-5 px-lg-0">
        <div className="container about px-lg-0">
          <div className="row g-0 mx-lg-0">
            <div className="col-lg-6 ps-lg-0" style={{ minHeight: 400 }}>
              <div className="position-relative h-100">
                <img className="position-absolute img-fluid w-100 h-100" src="img/feature.jpg" style={{ objectFit: 'cover' }} alt="Traffic Signs and Vehicle Counting" />
              </div>
            </div>
            <div className="col-lg-6 about-text py-5 wow fadeIn" data-wow-delay="0.5s">
              <div className="p-lg-5 pe-lg-0">
                <div className="bg-primary mb-3" style={{ width: 60, height: 2 }} />
                <h1 className="display-5 mb-4">Traffic Signs & Vehicle Counting</h1>
                <p className="mb-4 pb-2">We specialize in cutting-edge traffic monitoring solutions, offering advanced traffic sign recognition and accurate vehicle counting systems to enhance road safety and optimize traffic management.</p>
                <div className="row g-4 mb-4 pb-3">
                  <div className="col-sm-6 wow fadeIn" data-wow-delay="0.1s">
                    <div className="d-flex align-items-center">
                      <div className="btn-square bg-white rounded-circle" style={{ width: 64, height: 64 }}>
                        <img className="img-fluid" src="img/icon/icon-1.png" alt="Traffic Signs Icon" />
                      </div>
                      <div className="ms-4">
                        <p className="fw-medium text-primary mb-0">Traffic Signs Identified</p>
                      </div>
                    </div>
                  </div>
                  <div className="col-sm-6 wow fadeIn" data-wow-delay="0.3s">
                    <div className="d-flex align-items-center">
                      <div className="btn-square bg-white rounded-circle" style={{ width: 64, height: 64 }}>
                        <img className="img-fluid" src="img/icon/icon-5.png" alt="Vehicle Count Icon" />
                      </div>
                      <div className="ms-4">
                        <p className="fw-medium text-primary mb-0">Vehicles Counted</p>
                      </div>
                    </div>
                  </div>
                </div>
              
              </div>
            </div>
          </div>
        </div>
      </div>
  {/* About End */}


  <Footer />
</div>

  );
}

export default About;