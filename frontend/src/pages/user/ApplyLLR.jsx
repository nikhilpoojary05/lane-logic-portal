import { useState, useEffect } from 'react';
import { Button, TextField, FormControl, InputLabel, Select, MenuItem, Container, Typography } from '@mui/material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { useNotify } from '../../Component/Feedback';
import { useNavigate } from 'react-router-dom';
import { format, addMonths, parseISO } from 'date-fns';
import UserHeader from "../../Component/UserHeader";
import Footer from '../../Component/Footer';

const ApplyLLR = () => {
    const [username, setUsername] = useState('');
    const notify = useNotify();
    const navigate = useNavigate();
    
    // Calculate today's date and 6 months later
    const today = new Date();
    const sixMonthsLater = addMonths(today, 6);
    
    // Format dates for input fields (YYYY-MM-DD)
    const formattedToday = format(today, 'yyyy-MM-dd');
    const formattedExpiryDate = format(sixMonthsLater, 'yyyy-MM-dd');
    
    const [formData, setFormData] = useState({ 
        user_id: '', 
        username: '',
        status: 'Pending', 
        LLR_no: 'Assigned automatically', 
        LLR_issue_date: formattedToday, 
        LLR_expiry_date: formattedExpiryDate, 
        RTO_name: '', 
        State: '', 
        Email: '',
        contact_no: ''
    });

    useEffect(() => {
        const fetchCurrentUser = async () => {
            try {
                const { data: user } = await api.get('/auth/me');
                setUsername(user.name);
                setFormData(prev => ({
                    ...prev,
                    user_id: user.user_id,
                    username: user.name
                }));
            } catch (error) {
                notify.error(apiErrorMessage(error, 'Could not load your details.'));
            }
        };

        fetchCurrentUser();
    }, [notify]);
    
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        // Ensure we have valid date objects first, then format them
        let submissionData = { ...formData };
        
        try {
            // Create proper Date objects from the stored date strings in formData
            const issueDate = parseISO(formData.LLR_issue_date);
            const expiryDate = parseISO(formData.LLR_expiry_date);
            
            // Format dates to dd/MM/yyyy format for submission
            submissionData = {
                ...formData,
                LLR_issue_date: format(issueDate, 'dd/MM/yyyy'),
                LLR_expiry_date: format(expiryDate, 'dd/MM/yyyy')
            };
        } catch {
            notify.error('Invalid date format. Please check the dates.');
            return;
        }
        

        try {
            const { data } = await api.post('/learner_license', submissionData);
            notify.success(`LLR application submitted. Your LLR number is ${data.LLR_no}.`);
            navigate('/my-applications');
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Error submitting application. Please try again.'));
        }
    };

    return (
        <>
         <UserHeader />
        <Container maxWidth="sm">
            <Typography variant="h4" gutterBottom>Apply for Learner License (LLR)</Typography>
            <form onSubmit={handleSubmit}>
                <FormControl fullWidth margin="normal">
                    <TextField
                        label="User ID"
                        name="user_id"
                        value={formData.user_id}
                        disabled
                    />
                </FormControl>
                <FormControl fullWidth margin="normal">
                    <TextField
                        label="Username"
                        name="username"
                        value={username}
                        disabled
                    />
                </FormControl>
                <FormControl fullWidth margin="normal">
                    <InputLabel id="apply-status-label">Status</InputLabel>
                    <Select labelId="apply-status-label"
                        name="status"
                        value={formData.status}
                        onChange={handleChange}
                        displayEmpty
                        disabled
                    >
                        <MenuItem value="Pending">Pending</MenuItem>
                    </Select>
                </FormControl>
                <TextField
                    margin="dense"
                    name="LLR_no"
                    label="LLR Number"
                    type="text"
                    fullWidth
                    value={formData.LLR_no}
                    onChange={handleChange}
                    disabled
                />
                <TextField
                    margin="dense"
                    name="LLR_issue_date"
                    label="LLR Issue Date"
                    type="date"
                    fullWidth
                    value={formData.LLR_issue_date}
                    onChange={handleChange}
                    disabled
                    helperText="Today's date (auto-filled)"
                    InputLabelProps={{ shrink: true }}
                />
                <TextField
                    margin="dense"
                    name="LLR_expiry_date"
                    label="LLR Expiry Date"
                    type="date"
                    fullWidth
                    value={formData.LLR_expiry_date}
                    onChange={handleChange}
                    disabled
                    helperText="6 months validity from issue date (auto-filled)"
                    InputLabelProps={{ shrink: true }}
                />
                <TextField
                    margin="dense"
                    name="RTO_name"
                    label="RTO Name"
                    type="text"
                    fullWidth
                    value={formData.RTO_name}
                    onChange={handleChange}
                    required
                />
                <TextField
                    margin="dense"
                    name="State"
                    label="State"
                    type="text"
                    fullWidth
                    value={formData.State}
                    onChange={handleChange}
                    required
                />
                <TextField
                    margin="dense"
                    name="Email"
                    label="Email"
                    type="email"
                    fullWidth
                    value={formData.Email}
                    onChange={handleChange}
                    required
                />
                <TextField
                    margin="dense"
                    name="contact_no"
                    label="Contact number"
                    type="tel"
                    fullWidth
                    value={formData.contact_no}
                    onChange={handleChange}
                    required
                    autoComplete="tel-national"
                    inputProps={{ inputMode: 'numeric', maxLength: 10, pattern: '[0-9]{10}' }}
                    helperText="10 digits. It will be printed on your driving license."
                />
                <Button 
                    type="submit" 
                    variant="contained" 
                    color="primary" 
                    fullWidth
                    style={{ marginTop: '20px', marginBottom: '20px', background
                    : '#000000'
                     }}
                >
                    Apply
                </Button>
            </form>
        </Container>
              <Footer />
  </>
    );
};

export default ApplyLLR;