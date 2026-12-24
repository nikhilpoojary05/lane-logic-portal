import { useState } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';
import { saveSession, homeFor } from '../auth';
import Footer from '../Component/Footer';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();

  const validateForm = () => {
    let valid = true;
    let newErrors = {};

    if (!email) {
      newErrors.email = 'Email is required';
      valid = false;
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Invalid email format';
      valid = false;
    }

    if (!password) {
      newErrors.password = 'Password is required';
      valid = false;
    }

    setErrors(newErrors);
    return valid;
  };

  const handleSubmit = (e) => {
    e.preventDefault(); // Enter or the button: log in without reloading the page
    handleLogin();
  };

  const handleLogin = async () => {
    if (!validateForm()) return;

    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, user_id, role } = response.data;

      saveSession({ token, role, user_id });
      navigate(homeFor(role));
    } catch (error) {
      // 401 = wrong credentials; anything else (429 rate limit, 500, server down) has its own message
      const message = error.response?.status === 401
        ? 'Invalid email or password'
        : error.response?.data?.message || 'Could not reach the server. Please try again.';
      setErrors({ general: message });
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <div className="container-fluid bg-primary py-5 mb-5" style={{backgroundImage: 'url(img/traffic-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center'}}>
        <div className="container py-5">
          <div className="row justify-content-center">
            <div className="col-lg-17 text-center">
              <h1 className="display-3 text-white animated slideInDown">Welcome Back</h1>
              <div className="bg-white mb-3 mx-auto" style={{ width: 100, height: 3 }} />
              <p className="text-white fs-5 mb-4">Log in to access your traffic management account</p>
            </div>
          </div>
        </div>
      </div>

      {/* Login Form */}
      <div className="container-xxl py-5">
        <div className="container">
          <div className="text-center wow fadeInUp" data-wow-delay="0.1s">
            <div className="bg-primary mb-3 mx-auto" style={{ width: 60, height: 2 }} />
            <h1 className="display-5 mb-5">Login to Your Account</h1>
          </div>
          <div className="row g-4">
            <div className="col-lg-6 col-md-8 mx-auto wow fadeInUp" data-wow-delay="0.3s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mx-auto mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-3.png" alt="Login Icon" />
                </div>

                <form onSubmit={handleSubmit} noValidate>
                {/* Email Input */}
                <div className="form-floating mb-3">
                  <input 
                    type="email" 
                    className={`form-control ${errors.email ? 'is-invalid' : ''}`} 
                    id="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <label htmlFor="email">Email address</label>
                  {errors.email && <div className="invalid-feedback">{errors.email}</div>}
                </div>

                {/* Password Input */}
                <div className="form-floating mb-4">
                  <input 
                    type="password" 
                    className={`form-control ${errors.password ? 'is-invalid' : ''}`} 
                    id="password"
                    autoComplete="current-password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <label htmlFor="password">Password</label>
                  {errors.password && <div className="invalid-feedback">{errors.password}</div>}
                </div>

                {errors.general && <div className="alert alert-danger text-center">{errors.general}</div>}

                {/* Login Button */}
                <div className="text-center">
                  <button type="submit" className="btn btn-primary py-3 px-5">
                    Login
                  </button>
                </div>
                </form>

                {/* Links */}
                <div className="text-center mt-4">
                  <p>
                    Don't have an account? 
                    <a href="/register" className="text-primary ms-2">Register here</a>
                  </p>
                  <p className="mt-2">
                    <a href="/forgot-password" className="text-secondary">Forgot Password?</a>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="container-xxl py-5">
        <div className="container">
          <div className="row g-4">
            <div className="col-md-4 col-lg-4 wow fadeIn" data-wow-delay="0.1s">
              <div className="h-100 bg-dark p-4 p-xl-5">
                <h5 className="text-white">Manage Your License</h5>
                <hr className="w-25" />
                <span className="text-white">Access your license details and track application status.</span>
              </div>
            </div>
            <div className="col-md-4 col-lg-4 wow fadeIn" data-wow-delay="0.3s">
              <div className="h-100 bg-dark p-4 p-xl-5">
                <h5 className="text-white">Schedule Tests</h5>
                <hr className="w-25" />
                <span className="text-white">Book your driving tests and manage appointments.</span>
              </div>
            </div>
            <div className="col-md-4 col-lg-4 wow fadeIn" data-wow-delay="0.5s">
              <div className="h-100 bg-dark p-4 p-xl-5">
                <h5 className="text-white">Traffic Updates</h5>
                <hr className="w-25" />
                <span className="text-white">Stay informed about traffic rules and announcements.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default Login;
