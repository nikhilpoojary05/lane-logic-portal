import { useState, useEffect } from 'react';
import PagedGrid from '../../Component/PagedGrid';
import usePagedRows from '../../usePagedRows';
import { IconButton, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, FormControl, InputLabel, Select, MenuItem, FormHelperText } from '@mui/material';
import { Edit, Delete } from '@mui/icons-material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { useNotify, useConfirm } from '../../Component/Feedback';
import AdminNavbar from '../../Component/AdminNavbar';
import { format, parse, parseISO, isValid } from 'date-fns';
import SideLayout from '../../Component/SideLayout';

const showDate = (iso) => (iso ? format(parseISO(iso), 'dd/MM/yyyy') : '');
const toRow = (llr) => ({
    ...llr,
    username: llr.username || 'Unknown',
    application_date: llr.application_date ? format(new Date(llr.application_date), 'dd/MM/yyyy') : 'N/A'
});

const ManageLLR = () => {
    const { rows: llrApplications, reload: fetchLlrApplications, grid } = usePagedRows('/learner_license', { toRow, errorMessage: 'Could not load LLR applications.' });
    const [open, setOpen] = useState(false);
    const [formData, setFormData] = useState({ user_id: '', status: '', LLR_no: '', LLR_issue_date: '', LLR_expiry_date: '', RTO_name: '', State: '', Email: '' });
    const [isEditing, setIsEditing] = useState(false);
    const [editLlrId, setEditLlrId] = useState(null);
    const [users, setUsers] = useState([]);
    const notify = useNotify();
    const confirm = useConfirm();
    const [errors, setErrors] = useState({ user_id: '', status: '', LLR_no: '', LLR_issue_date: '', LLR_expiry_date: '', RTO_name: '', State: '', Email: '' });
    const [touched, setTouched] = useState({ user_id: false, status: false, LLR_no: false, LLR_issue_date: false, LLR_expiry_date: false, RTO_name: false, State: false, Email: false });

    const validateForm = () => {
        let valid = true;
        let newErrors = { user_id: '', status: '', LLR_no: '', LLR_issue_date: '', LLR_expiry_date: '', RTO_name: '', State: '', Email: '' };
        
        if (!formData.user_id) {
            newErrors.user_id = 'User is required';
            valid = false;
        }
        if (!formData.status) {
            newErrors.status = 'Status is required';
            valid = false;
        }
        if (!formData.LLR_no) {
            newErrors.LLR_no = 'LLR number is required';
            valid = false;
        }
        if (!formData.LLR_issue_date) {
            newErrors.LLR_issue_date = 'LLR issue date is required';
            valid = false;
        }
        if (!formData.LLR_expiry_date) {
            newErrors.LLR_expiry_date = 'LLR expiry date is required';
            valid = false;
        }
        if (!formData.RTO_name) {
            newErrors.RTO_name = 'RTO name is required';
            valid = false;
        }
        if (!formData.State) {
            newErrors.State = 'State is required';
            valid = false;
        }
        if (!formData.Email) {
            newErrors.Email = 'Email is required';
            valid = false;
        }
        
        setErrors(newErrors);
        return valid;
    };

// For the <input type="date"> fields: API dates are already YYYY-MM-DD; the grid shows dd/MM/yyyy
const formatDateForInput = (value) => {
    if (!value) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const parsed = parse(value, 'dd/MM/yyyy', new Date());
    return isValid(parsed) ? format(parsed, 'yyyy-MM-dd') : '';
};

    useEffect(() => {
        api.get('/auth/users')
            .then((response) => setUsers(response.data))
            .catch((error) => notify.error(apiErrorMessage(error, 'Could not load the list of users.')));
    }, [notify]);

    const handleOpen = () => {
        setIsEditing(false);
        setFormData({ user_id: '', status: '', LLR_no: 'Assigned automatically', LLR_issue_date: '', LLR_expiry_date: '', RTO_name: '', State: '', Email: '' });
        setErrors({ user_id: '', status: '', LLR_no: '', LLR_issue_date: '', LLR_expiry_date: '', RTO_name: '', State: '', Email: '' });
        setTouched({ user_id: false, status: false, LLR_no: false, LLR_issue_date: false, LLR_expiry_date: false, RTO_name: false, State: false, Email: false });
        setOpen(true);
    };

    const handleClose = () => {
        setOpen(false);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value || prev[name] }))
        
        // Validate field on change
        let newErrors = { ...errors };
        if (name === 'user_id' && !value) {
            newErrors.user_id = 'User is required';
        } else if (name === 'user_id') {
            newErrors.user_id = '';
        }
        
        if (name === 'status' && !value) {
            newErrors.status = 'Status is required';
        } else if (name === 'status') {
            newErrors.status = '';
        }

        if (name === 'LLR_no' && !value) {
            newErrors.LLR_no = 'LLR number is required';
        } else if (name === 'LLR_no') {
            newErrors.LLR_no = '';
        }

        if (name === 'LLR_issue_date' && !value) {
            newErrors.LLR_issue_date = 'LLR issue date is required';
        } else if (name === 'LLR_issue_date') {
            newErrors.LLR_issue_date = '';
        }

        if (name === 'LLR_expiry_date' && !value) {
            newErrors.LLR_expiry_date = 'LLR expiry date is required';
        } else if (name === 'LLR_expiry_date') {
            newErrors.LLR_expiry_date = '';
        }

        if (name === 'RTO_name' && !value) {
            newErrors.RTO_name = 'RTO name is required';
        } else if (name === 'RTO_name') {
            newErrors.RTO_name = '';
        }

        if (name === 'State' && !value) {
            newErrors.State = 'State is required';
        } else if (name === 'State') {
            newErrors.State = '';
        }

        if (name === 'Email' && !value) {
            newErrors.Email = 'Email is required';
        } else if (name === 'Email') {
            newErrors.Email = '';
        }
        
        setErrors(newErrors);
    };

    const handleBlur = (field) => {
        setTouched({ ...touched, [field]: true });
        
        // Validate the field on blur
        let newErrors = { ...errors };
        if (field === 'user_id' && !formData.user_id) {
            newErrors.user_id = 'User is required';
        }
        
        if (field === 'status' && !formData.status) {
            newErrors.status = 'Status is required';
        }

        if (field === 'LLR_no' && !formData.LLR_no) {
            newErrors.LLR_no = 'LLR number is required';
        }

        if (field === 'LLR_issue_date' && !formData.LLR_issue_date) {
            newErrors.LLR_issue_date = 'LLR issue date is required';
        }

        if (field === 'LLR_expiry_date' && !formData.LLR_expiry_date) {
            newErrors.LLR_expiry_date = 'LLR expiry date is required';
        }

        if (field === 'RTO_name' && !formData.RTO_name) {
            newErrors.RTO_name = 'RTO name is required';
        }

        if (field === 'State' && !formData.State) {
            newErrors.State = 'State is required';
        }

        if (field === 'Email' && !formData.Email) {
            newErrors.Email = 'Email is required';
        }
        
        setErrors(newErrors);
    };

    const handleSubmit = async () => {
        // Mark all fields as touched
        setTouched({ user_id: true, status: true, LLR_no: true, LLR_issue_date: true, LLR_expiry_date: true, RTO_name: true, State: true, Email: true });
        
        if (!validateForm()) return;
        
        try {
            // Format dates to dd/MM/yyyy before sending to API
            const formattedData = {
                ...formData,
                LLR_issue_date: formData.LLR_issue_date ? format(parseISO(formData.LLR_issue_date), 'dd/MM/yyyy') : '',
                LLR_expiry_date: formData.LLR_expiry_date ? format(parseISO(formData.LLR_expiry_date), 'dd/MM/yyyy') : ''
            };
            
            
            if (isEditing) {
                await api.put(`/learner_license/${editLlrId}`, formattedData);
            } else {
                await api.post('/learner_license', formattedData);
            }
            notify.success(isEditing ? 'LLR application updated.' : 'LLR application added.');
            fetchLlrApplications();
            handleClose();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not save the LLR application.'));
        }
    };

    const handleEdit = (llr_id) => {
        const application = llrApplications.find((a) => a.ll_id === llr_id);
        
        // Format dates for the date input (YYYY-MM-DD)
        const formattedApplication = {
            ...application,
            LLR_issue_date: formatDateForInput(application.LLR_issue_date),
            LLR_expiry_date: formatDateForInput(application.LLR_expiry_date)
        };
        
        
        setFormData(formattedApplication);
        setEditLlrId(llr_id);
        setIsEditing(true);
        setErrors({ user_id: '', status: '', LLR_no: '', LLR_issue_date: '', LLR_expiry_date: '', RTO_name: '', State: '', Email: '' });
        setTouched({ user_id: false, status: false, LLR_no: false, LLR_issue_date: false, LLR_expiry_date: false, RTO_name: false, State: false, Email: false });
        setOpen(true);
    };

    const handleDelete = async (llr_id) => {
        const llr = llrApplications.find((a) => a.ll_id === llr_id);
        const ok = await confirm({
            title: `Delete LLR ${llr?.LLR_no || ''}?`,
            message: "The applicant's driving tests and any driving license issued from this LLR are deleted too. This cannot be undone.",
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        try {
            await api.delete(`/learner_license/${llr_id}`);
            notify.success('LLR application deleted.');
            fetchLlrApplications();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not delete the LLR application.'));
        }
    };

    const columns = [
        { field: 'll_id', headerName: 'ID', width: 60 },
        { field: 'username', headerName: 'User', width: 120 },
        { field: 'status', headerName: 'Status', width: 100 },
        { field: 'application_date', headerName: 'Application Date', width: 130 },
        { field: 'LLR_no', headerName: 'LLR Number', width: 150 },
        { field: 'LLR_issue_date', headerName: 'LLR Issue Date', width: 130, valueFormatter: showDate },
        { field: 'LLR_expiry_date', headerName: 'LLR Expiry Date', width: 130, valueFormatter: showDate },
        { field: 'RTO_name', headerName: 'RTO Name', width: 105 },
        { field: 'State', headerName: 'State', width: 110 },
        { field: 'Email', headerName: 'Email', width: 180 },
        { field: 'contact_no', headerName: 'Contact', width: 120, valueGetter: (value) => value || '—' },
        {
            field: 'actions',
            headerName: 'Actions',
            sortable: false,
            width: 100,
            renderCell: (params) => (
                <>
                    <IconButton onClick={() => handleEdit(params.row.ll_id)} color="primary" aria-label={`Edit LLR ${params.row.LLR_no}`}>
                        <Edit />
                    </IconButton>
                    <IconButton onClick={() => handleDelete(params.row.ll_id)} color="secondary" aria-label={`Delete LLR ${params.row.LLR_no}`}>
                        <Delete />
                    </IconButton>
                </>
            ),
        },
    ];

    return (
        <SideLayout navbar={<AdminNavbar />} tinted>
                <h2>Manage LLR Applications</h2>
                <Button variant="contained" color="primary" onClick={handleOpen} style={{ marginBottom: '10px' }}>
                    Add Application
                </Button>
                <PagedGrid table={grid} searchLabel="Search name, LLR, status or RTO" columns={columns} getRowId={(row) => row.ll_id} />

                <Dialog open={open} onClose={handleClose}>
                    <DialogTitle>{isEditing ? 'Edit Application' : 'Add Application'}</DialogTitle>
                    <DialogContent>
                        <FormControl 
                            fullWidth 
                            margin="dense" 
                            error={touched.user_id && Boolean(errors.user_id)}
                        >
                            <InputLabel id="llr-username-label">Username</InputLabel>
                            <Select labelId="llr-username-label"
                                name="user_id"
                                value={formData.user_id}
                                onChange={handleChange}
                                onBlur={() => handleBlur('user_id')}
                                disabled={isEditing}
                            >
                                {users.map((user) => (
                                    <MenuItem key={user.user_id} value={user.user_id}>
                                        {user.name}
                                    </MenuItem>
                                ))}
                            </Select>
                            {touched.user_id && errors.user_id && (
                                <FormHelperText>{errors.user_id}</FormHelperText>
                            )}
                        </FormControl>
                        <FormControl 
                            fullWidth 
                            margin="dense" 
                            error={touched.status && Boolean(errors.status)}
                        >
                            <InputLabel id="llr-status-label">Status</InputLabel>
                            <Select labelId="llr-status-label"
                                name="status"
                                value={formData.status}
                                onChange={handleChange}
                                onBlur={() => handleBlur('status')}
                                displayEmpty
                            >
                                <MenuItem value="Pending">Pending</MenuItem>
                                <MenuItem value="Approved">Approved</MenuItem>
                                <MenuItem value="Rejected">Rejected</MenuItem>
                            </Select>
                            {touched.status && errors.status && (
                                <FormHelperText>{errors.status}</FormHelperText>
                            )}
                        </FormControl>
                        <TextField
                            margin="dense"
                            name="LLR_no"
                            label="LLR Number"
                            type="text"
                            fullWidth
                            value={formData.LLR_no}
                            onChange={handleChange}
                            onBlur={() => handleBlur('LLR_no')}
                            error={touched.LLR_no && Boolean(errors.LLR_no)}
                            helperText={touched.LLR_no && errors.LLR_no}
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
                            onBlur={() => handleBlur('LLR_issue_date')}
                            error={touched.LLR_issue_date && Boolean(errors.LLR_issue_date)}
                            helperText={touched.LLR_issue_date && errors.LLR_issue_date}
                            InputLabelProps={{
                                shrink: true,
                            }}
                        />
                        <TextField
                            margin="dense"
                            name="LLR_expiry_date"
                            label="LLR Expiry Date"
                            type="date"
                            fullWidth
                            value={formData.LLR_expiry_date}
                            onChange={handleChange}
                            onBlur={() => handleBlur('LLR_expiry_date')}
                            error={touched.LLR_expiry_date && Boolean(errors.LLR_expiry_date)}
                            helperText={touched.LLR_expiry_date && errors.LLR_expiry_date}
                            InputLabelProps={{
                                shrink: true,
                            }}
                        />
                        <TextField
                            margin="dense"
                            name="RTO_name"
                            label="RTO Name"
                            type="text"
                            fullWidth
                            value={formData.RTO_name}
                            onChange={handleChange}
                            onBlur={() => handleBlur('RTO_name')}
                            error={touched.RTO_name && Boolean(errors.RTO_name)}
                            helperText={touched.RTO_name && errors.RTO_name}
                        />
                        <TextField
                            margin="dense"
                            name="State"
                            label="State"
                            type="text"
                            fullWidth
                            value={formData.State}
                            onChange={handleChange}
                            onBlur={() => handleBlur('State')}
                            error={touched.State && Boolean(errors.State)}
                            helperText={touched.State && errors.State}
                        />
                        <TextField
                            margin="dense"
                            name="Email"
                            label="Email"
                            type="email"
                            fullWidth
                            value={formData.Email}
                            onChange={handleChange}
                            onBlur={() => handleBlur('Email')}
                            error={touched.Email && Boolean(errors.Email)}
                            helperText={touched.Email && errors.Email}
                        />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={handleClose} color="secondary">
                            Cancel
                        </Button>
                        <Button onClick={handleSubmit} color="primary">
                            {isEditing ? 'Update' : 'Add'}
                        </Button>
                    </DialogActions>
                </Dialog>
        </SideLayout>
    );
};

export default ManageLLR;