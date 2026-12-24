import { useState, useEffect, useCallback } from 'react';
import PagedGrid from '../../Component/PagedGrid';
import usePagedRows from '../../usePagedRows';
import { IconButton, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import { Edit } from '@mui/icons-material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { useNotify } from '../../Component/Feedback';
import { format, parseISO } from 'date-fns';
import StaffNavbar from '../../Component/StaffNavbar';
import SideLayout from '../../Component/SideLayout';

const toRow = (test) => ({
    ...test,
    test_date: format(parseISO(test.test_date), 'dd/MM/yyyy'),
    test_time: format(new Date(`2000-01-01 ${test.test_time}`), 'hh:mm a')
});

const EvalDrivingTest = () => {
    const { reload: fetchDrivingTests, grid } = usePagedRows('/driving_test', { toRow, errorMessage: 'Could not load driving tests.' });
    const [open, setOpen] = useState(false);
    const [formData, setFormData] = useState({
        test_id: '',
        rto_officer_id: '',
        score: '',
        status: '',
        remarks: ''
    });
    const [rtoOfficers, setRtoOfficers] = useState([]);
    const notify = useNotify();

    const fetchRtoOfficers = useCallback(async () => {
        try {
            const response = await api.get('/auth/users/rto');
            setRtoOfficers(response.data);
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not load the list of RTO officers.'));
        }
    }, [notify]);

    useEffect(() => {
        fetchRtoOfficers();
    }, [fetchRtoOfficers]);

    const handleClose = () => {
        setOpen(false);
        setFormData({
            test_id: '',
            rto_officer_id: '',
            score: '',
            status: '',
            remarks: ''
        });
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleEdit = (test) => {
        setFormData({
            test_id: test.test_id,
            rto_officer_id: test.rto_officer_id || '',
            score: test.score || '',
            status: test.status || '',
            remarks: test.remarks || ''
        });
        setOpen(true);
    };

    const handleSubmit = async () => {
        try {
            const { data } = await api.post('/updateTestResult', formData);
            const license = data.license;
            if (license?.issued) {
                notify.success(`Result saved. Driving license ${license.license.driving_license_no} issued.`);
            } else if (license?.reason === 'missing_contact') {
                notify.warning("Result saved, but no driving license was issued: this applicant's LLR has no contact number. Issue it from Manage DL.");
            } else {
                notify.success('Test result saved.');
            }
            await fetchDrivingTests();
            handleClose();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not save the test result.'));
        }
    };

    const columns = [
        { field: 'test_id', headerName: 'Test ID', width: 100 },
        { field: 'username', headerName: 'Applicant', width: 150 },
        { field: 'LLR_no', headerName: 'LLR Number', width: 130 },
        { field: 'test_date', headerName: 'Test Date', width: 120 },
        { field: 'test_time', headerName: 'Test Time', width: 120 },
        { field: 'status', headerName: 'Status', width: 120 },
        { field: 'score', headerName: 'Score', width: 100 },
        { field: 'remarks', headerName: 'Remarks', width: 150 },
        {
            field: 'actions',
            headerName: 'Actions',
            sortable: false,
            width: 100,
            renderCell: (params) => (
                <IconButton onClick={() => handleEdit(params.row)} color="primary" aria-label={`Evaluate test ${params.row.test_id}`}>
                    <Edit />
                </IconButton>
            ),
        },
    ];

    return (
        <SideLayout navbar={<StaffNavbar />}>
                <h2>Evaluate Driving Tests</h2>
                
                <PagedGrid table={grid} searchLabel="Search applicant, LLR, status or remarks" height={600} columns={columns} getRowId={(row) => row.test_id} />

                <Dialog open={open} onClose={handleClose}>
                    <DialogTitle>Evaluate Driving Test</DialogTitle>
                    <DialogContent>
                        <TextField
                            margin="dense"
                            name="test_id"
                            label="Test ID"
                            fullWidth
                            value={formData.test_id}
                            disabled
                        />
                        <FormControl fullWidth margin="dense">
                            <InputLabel id="eval-rto-officer-label">RTO Officer</InputLabel>
                            <Select labelId="eval-rto-officer-label"
                                name="rto_officer_id"
                                value={formData.rto_officer_id}
                                onChange={handleChange}
                                label="RTO Officer"
                            >
                                {rtoOfficers.map((officer) => (
                                    <MenuItem key={officer.user_id} value={officer.user_id}>
                                        {officer.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <TextField
                            margin="dense"
                            name="score"
                            label="Score"
                            type="number"
                            fullWidth
                            value={formData.score}
                            onChange={handleChange}
                        />
                        <FormControl fullWidth margin="dense">
                            <InputLabel id="eval-status-label">Status</InputLabel>
                            <Select labelId="eval-status-label"
                                name="status"
                                value={formData.status}
                                onChange={handleChange}
                                label="Status"
                            >
                                <MenuItem value="Scheduled">Scheduled</MenuItem>
                                <MenuItem value="Passed">Passed</MenuItem>
                                <MenuItem value="Failed">Failed</MenuItem>
                            </Select>
                        </FormControl>
                        <TextField
                            margin="dense"
                            name="remarks"
                            label="Remarks"
                            fullWidth
                            multiline
                            rows={4}
                            value={formData.remarks}
                            onChange={handleChange}
                        />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={handleClose} color="secondary">
                            Cancel
                        </Button>
                        <Button onClick={handleSubmit} color="primary">
                            Update Result
                        </Button>
                    </DialogActions>
                </Dialog>
        </SideLayout>
    );
};

export default EvalDrivingTest;