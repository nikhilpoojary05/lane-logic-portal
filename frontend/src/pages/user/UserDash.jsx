import { useState, useEffect } from "react";
import {
  Container,
  Typography,
  Button,
  CircularProgress
} from "@mui/material";
import api from '../../api';
import { useNavigate } from "react-router-dom";
import LogoutButton from "../../Component/LogoutButton";

import UserHeader from "../../Component/UserHeader";
import Footer from '../../Component/Footer';
import { useNotify } from '../../Component/Feedback';

const UserDash = () => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const notify = useNotify();

  useEffect(() => {
    const fetchUserData = async () => {
      const userId = localStorage.getItem('user_id');
      console.log("userId from localStorage:", userId);
      
      if (!userId) {
        navigate('/login');
        return;
      }

      try {
        setIsLoading(true);
        const response = await api.get('/user-details');
        setUser(response.data);
      } catch (error) {
        setError(error.response?.data?.message || "Error fetching user details");
        console.error("Error fetching user details:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();
  }, [navigate]);

  const handleApplyLLR = () => {
    navigate("/apply-llr");
  };

  const handleScheduleTest = () => {
    if (!user?.ll_id) {
      notify.info("Please apply for a Learner's License first.");
      return;
    }
    navigate("/schedule-test");
  };

  if (isLoading) {
    return (
      <Container sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Container>
    );
  }

  if (error) {
    return (
      <Container sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <Typography color="error">{error}</Typography>
      </Container>
    );
  }

  return (
    <div>
      <UserHeader />
      
      {/* Welcome Banner */}
      <div className="container-fluid bg-light overflow-hidden my-5 px-lg-0">
        <div className="container about px-lg-0">
          <div className="row g-0 mx-lg-0">
            <div className="col-lg-6 ps-lg-0" style={{ minHeight: 300 }}>
              <div className="position-relative h-100">
                <img 
                  className="position-absolute img-fluid w-100 h-100" 
                  src="img/driving-license.jpg" 
                  style={{ objectFit: 'cover' }} 
                  alt="Driving License" 
                />
              </div>
            </div>
            <div className="col-lg-6 about-text py-5 wow fadeIn" data-wow-delay="0.5s">
              <div className="p-lg-5 pe-lg-0">
                <div className="bg-primary mb-3" style={{ width: 60, height: 2 }} />
                <h1 className="display-5 mb-4">Welcome, {user?.name || "User"}!</h1>
                <p className="mb-4 pb-2">Manage your license applications and driving tests from your personal dashboard.</p>
                <div className="row g-4 mb-4 pb-3">
                  <div className="col-sm-12 wow fadeIn" data-wow-delay="0.1s">
                    <div className="d-flex align-items-center">
                      <div className="btn-square bg-white rounded-circle" style={{ width: 64, height: 64 }}>
                        <img className="img-fluid" src="img/icon/icon-1.png" alt="License Icon" />
                      </div>
                      <div className="ms-4">
                        <p className="fw-medium text-primary mb-0">Your Learner's License ID: {user?.ll_id || "Not Applied"}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Services/Actions */}
      <div className="container-xxl py-5">
        <div className="container">
          <div className="text-center">
            <div className="bg-primary mb-3 mx-auto" style={{ width: 60, height: 2 }} />
            <h1 className="display-5 mb-5">License Services</h1>
          </div>
          <div className="row g-4">
            <div className="col-md-6 wow fadeIn" data-wow-delay="0.1s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-6.png" alt="LLR Icon" />
                </div>
                <h4 className="mb-3">Apply for Learner's License</h4>
                <p className="mb-4">Start your journey to becoming a licensed driver by applying for a Learner's License.</p>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleApplyLLR}
                  disabled={!!user?.ll_id}
                  fullWidth
                  sx={{ mt: 2 }}
                >
                  {user?.ll_id ? "Already Applied" : "Apply for LLR"}
                </Button>
              </div>
            </div>
            <div className="col-md-6 wow fadeIn" data-wow-delay="0.3s">
              <div className="service-item border h-100 p-5">
                <div className="btn-square bg-light rounded-circle mb-4" style={{ width: 64, height: 64 }}>
                  <img className="img-fluid" src="img/icon/icon-8.png" alt="Driving Test Icon" />
                </div>
                <h4 className="mb-3">Schedule Driving Test</h4>
                <p className="mb-4">Ready to demonstrate your driving skills? Schedule your driving test at a convenient time.</p>
                <Button 
                  variant="contained" 
                  color="secondary" 
                  onClick={handleScheduleTest}
                  fullWidth
                  sx={{ mt: 2 }}
                >
                  Schedule Test
                </Button>
              </div>
            </div>
          </div>
          
          {/* Logout Button Row */}
          <div className="row mt-5">
            <div className="col-12 text-center">
              <LogoutButton />
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default UserDash;