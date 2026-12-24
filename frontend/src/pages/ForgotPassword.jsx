import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import apiErrorMessage from '../apiError';
import Footer from '../Component/Footer';
import { useNotify } from '../Component/Feedback';

const OTP_LENGTH = 6;

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(new Array(OTP_LENGTH).fill(''));
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const otpRefs = useRef([]);
  const navigate = useNavigate();
  const notify = useNotify();

  const validateEmail = (value) => /\S+@\S+\.\S+/.test(value);

  const focusOtp = (index) => otpRefs.current[index]?.focus();

  const handleOtpChange = (value, index) => {
    if (!/^\d*$/.test(value)) return; // digits only
    const digits = [...otp];
    digits[index] = value.slice(-1);
    setOtp(digits);
    if (value && index < OTP_LENGTH - 1) focusOtp(index + 1);
  };

  const handleOtpKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) focusOtp(index - 1);
  };

  // Pasting the whole code into any box fills all of them
  const handleOtpPaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    setOtp(Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] || ''));
    focusOtp(Math.min(pasted.length, OTP_LENGTH - 1));
  };

  const sendOTP = async (e) => {
    e.preventDefault();
    if (!email) return setError('Email is required');
    if (!validateEmail(email)) return setError('Enter a valid email');
    setError('');

    setBusy(true);
    try {
      const { data } = await api.post('/otp/forgot-password', { email });
      setInfo(data.message || 'If that email is registered, an OTP has been sent to it.');
      setStep(2);
    } catch (err) {
      setError(apiErrorMessage(err, 'Error sending OTP. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    const otpCode = otp.join('');
    if (otpCode.length !== OTP_LENGTH) return setError(`Enter the complete ${OTP_LENGTH}-digit OTP`);
    if (newPassword.length < 6) return setError('Password must be at least 6 characters');
    setError('');

    setBusy(true);
    try {
      await api.post('/otp/reset-password', { email, otp: otpCode, newPassword });
      notify.success('Password reset. Please log in with your new password.');
      navigate('/');
    } catch (err) {
      setError(apiErrorMessage(err, 'Invalid OTP. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <div className="container-fluid bg-primary py-5 mb-5" style={{ backgroundImage: 'url(img/traffic-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className="container py-5">
          <div className="row justify-content-center">
            <div className="col-lg-10 text-center">
              <h1 className="display-3 text-white animated slideInDown">Forgot Password</h1>
              <div className="bg-white mb-3 mx-auto" style={{ width: 100, height: 3 }} />
              <p className="text-white fs-5 mb-4">Reset your password to regain access to your account</p>
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Form */}
      <div className="container-xxl py-5">
        <div className="container">
          <div className="text-center wow fadeInUp" data-wow-delay="0.1s">
            <div className="bg-primary mb-3 mx-auto" style={{ width: 60, height: 2 }} />
            <h1 className="display-5 mb-5">Reset Your Password</h1>
          </div>
          <div className="row g-4">
            <div className="col-lg-6 col-md-8 mx-auto wow fadeInUp" data-wow-delay="0.3s">
              <div className="service-item border h-100 p-5">
                {error && <p className="text-danger text-center" role="alert">{error}</p>}

                {step === 1 && (
                  <form onSubmit={sendOTP} noValidate>
                    <div className="form-floating mb-3">
                      <input
                        type="email"
                        className="form-control"
                        id="email"
                        autoComplete="email"
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <label htmlFor="email">Email address</label>
                    </div>
                    <div className="text-center">
                      <button type="submit" className="btn btn-primary py-4 px-4" disabled={busy}>
                        {busy ? 'Sending…' : 'Send OTP'}
                      </button>
                    </div>
                  </form>
                )}

                {step === 2 && (
                  <form onSubmit={resetPassword} noValidate>
                    {info && <p className="text-success text-center" role="status">{info}</p>}
                    <div className="text-center mb-4">
                      <h5 id="otp-label">Enter OTP</h5>
                    </div>
                    <div className="d-flex justify-content-center gap-2 mb-4" role="group" aria-labelledby="otp-label">
                      {otp.map((value, index) => (
                        <input
                          key={index}
                          ref={(el) => (otpRefs.current[index] = el)}
                          type="text"
                          inputMode="numeric"
                          autoComplete={index === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
                          className="form-control text-center"
                          value={value}
                          onChange={(e) => handleOtpChange(e.target.value, index)}
                          onKeyDown={(e) => handleOtpKeyDown(e, index)}
                          onPaste={handleOtpPaste}
                          maxLength={1}
                          style={{ width: '50px', fontSize: '20px' }}
                        />
                      ))}
                    </div>
                    <div className="form-floating mb-4">
                      <input
                        type="password"
                        className="form-control"
                        id="newPassword"
                        autoComplete="new-password"
                        placeholder="New Password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                      <label htmlFor="newPassword">New Password</label>
                    </div>
                    <div className="text-center">
                      <button type="submit" className="btn btn-primary py-3 px-5" disabled={busy}>
                        {busy ? 'Resetting…' : 'Reset Password'}
                      </button>
                    </div>
                  </form>
                )}

                <p className="text-center mt-4 mb-0">
                  <a href="/" className="text-secondary">Back to login</a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default ForgotPassword;
