import { useState } from 'react';
import { changePassword } from '../../api';
import UserHeader from "../../Component/UserHeader";
import Footer from '../../Component/Footer';

const ChangePassword = () => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault(); // Enter or the button
    handlePasswordChange();
  };

  const handlePasswordChange = async () => {
    // Basic validation
    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirm password do not match.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('Password should be at least 6 characters long.');
      return;
    }

    try {
      setSuccessMessage(await changePassword(currentPassword, newPassword));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage('');
    } catch (error) {
      setSuccessMessage('');
      setErrorMessage(error.message);
    }
  };

  return (
    <div>
      <UserHeader />
    
      {/* Password Change Form */}
      <div className="container-xxl py-5">
        <div className="container">
          
          {/* Alert Messages */}
          {errorMessage && (
            <div className="row mb-4">
              <div className="col-md-8 mx-auto">
                <div className="bg-danger text-white p-3 rounded">
                  <i className="bi bi-exclamation-triangle me-2"></i>
                  {errorMessage}
                </div>
              </div>
            </div>
          )}
          
          {successMessage && (
            <div className="row mb-4">
              <div className="col-md-8 mx-auto">
                <div className="bg-success text-white p-3 rounded">
                  <i className="bi bi-check-circle me-2"></i>
                  {successMessage}
                </div>
              </div>
            </div>
          )}
          
          <div className="row g-4">
            <div className="col-md-8 mx-auto wow fadeIn" data-wow-delay="0.1s">
              <div className="service-item border h-100 p-5">
                <div className="row mb-4">
                  <div className="col-12">
                    <div className="btn-square bg-light rounded-circle mx-auto mb-4" style={{ width: 64, height: 64 }}>
                      <img className="img-fluid" src="img/icon/icon-3.png" alt="Password Icon" />
                    </div>
                    <h4 className="text-center mb-4">Update Your Password</h4>
                  </div>
                </div>
                
                <form onSubmit={handleSubmit} noValidate>
                <div className="row mb-4">
                  <div className="col-12">
                    <div className="form-floating mb-3">
                      <input
                        type="password"
                        className="form-control"
                        id="currentPassword"
                        autoComplete="current-password"
                        placeholder="Current Password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                      />
                      <label htmlFor="currentPassword">Current Password</label>
                    </div>
                    
                    <div className="form-floating mb-3">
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
                    
                    <div className="form-floating mb-4">
                      <input
                        type="password"
                        className="form-control"
                        id="confirmPassword"
                        autoComplete="new-password"
                        placeholder="Confirm New Password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                      <label htmlFor="confirmPassword">Confirm New Password</label>
                    </div>
                    
                    <div className="text-center">
                      <button
                        type="submit"
                        className="btn btn-primary py-3 px-5"
                      >
                        Submit
                      </button>
                    </div>
                  </div>
                </div>
                </form>
                
                <div className="row">
                  <div className="col-12">
                    <div className="border-top pt-4">
                      <h5 className="mb-3">Password Requirements:</h5>
                      <ul className="list-unstyled">
                        <li><i className="bi bi-check text-primary me-2"></i>At least 6 characters long</li>
                        
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default ChangePassword;