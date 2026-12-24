import UserHeader from "../../Component/UserHeader";
import Footer from '../../Component/Footer';

function Home() {
  return (
    <div>


      <UserHeader />

      {/* Facts Start */}
      <div className="container-xxl py-5">
        <div className="container">
          <div className="row g-4">
            <div className="col-md-6 col-lg-4 wow fadeIn" data-wow-delay="0.1s">
              <div className="h-100 bg-dark p-4 p-xl-5">
                <div className="d-flex align-items-center justify-content-between mb-4">
                  <div className="btn-square rounded-circle" style={{ width: 64, height: 64, background: '#000000' }}>
                    <img className="img-fluid" src="img/icon/icon-3.png" alt="Icon" />
                  </div>
                  <h1 className="display-1 mb-0" style={{ color: '#000000' }}>01</h1>
                </div>
                <h5 className="text-white">Traffic Sign Recognition</h5>
                <hr className="w-25" />
                <span>Our systems can detect and interpret traffic signs to ensure compliance and safety.</span>
              </div>
            </div>
            <div className="col-md-6 col-lg-4 wow fadeIn" data-wow-delay="0.3s">
              <div className="h-100 bg-dark p-4 p-xl-5">
                <div className="d-flex align-items-center justify-content-between mb-4">
                  <div className="btn-square rounded-circle" style={{ width: 64, height: 64, background: '#000000' }}>
                    <img className="img-fluid" src="img/icon/icon-4.png" alt="Icon" />
                  </div>
                  <h1 className="display-1 mb-0" style={{ color: '#000000' }}>02</h1>
                </div>
                <h5 className="text-white">Vehicle Counting</h5>
                <hr className="w-25" />
                <span>Accurate vehicle counting for traffic analysis and planning.</span>
              </div>
            </div>
            <div className="col-md-6 col-lg-4 wow fadeIn" data-wow-delay="0.5s">
              <div className="h-100 bg-dark p-4 p-xl-5">
                <div className="d-flex align-items-center justify-content-between mb-4">
                  <div className="btn-square rounded-circle" style={{ width: 64, height: 64, background: '#000000' }}>
                    <img className="img-fluid" src="img/icon/icon-2.png" alt="Icon" />
                  </div>
                  <h1 className="display-1 mb-0" style={{ color: '#000000' }}>03</h1>
                </div>
                <h5 className="text-white">24/7 Monitoring</h5>
                <hr className="w-25" />
                <span>Continuous monitoring of traffic conditions for real-time insights.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Facts End */}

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

      {/* Service Start */}
      <div className="container-xxl py-5">
        <div className="container">
          <div className="text-center">
            <div className="bg-primary mb-3 mx-auto" style={{ width: 60, height: 2 }} />
            <h1 className="display-5 mb-5">Our Services</h1>
          </div>
          <div className="row g-0 service-row">
            <div className="col-md-6 col-lg-3 wow fadeIn" data-wow-delay="0.1s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-6.png" alt="Icon" />
                </div>
                <h4 className="mb-3">Traffic Sign Recognition</h4>
                <p className="mb-4">Advanced systems to detect and interpret traffic signs for better compliance.</p>
               
              </div>
            </div>
            <div className="col-md-6 col-lg-3 wow fadeIn" data-wow-delay="0.3s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-8.png" alt="Icon" />
                </div>
                <h4 className="mb-3">Vehicle Counting</h4>
                <p className="mb-4">Accurate vehicle counting for traffic analysis and planning.</p>
              </div>
            </div>
            <div className="col-md-6 col-lg-3 wow fadeIn" data-wow-delay="0.5s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-9.png" alt="Icon" />
                </div>
                <h4 className="mb-3">Traffic Flow Optimization</h4>
                <p className="mb-4">Optimize traffic flow and reduce congestion with our smart solutions.</p>
              </div>
            </div>
            <div className="col-md-6 col-lg-3 wow fadeIn" data-wow-delay="0.7s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-3.png" alt="Icon" />
                </div>
                <h4 className="mb-3">Real-Time Monitoring</h4>
                <p className="mb-4">Continuous monitoring of traffic conditions for real-time insights.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Service End */}



  <Footer />
</div>

  );
}

export default Home;