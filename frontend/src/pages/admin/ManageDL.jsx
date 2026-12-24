import { useState, useEffect } from 'react';
import PagedGrid from '../../Component/PagedGrid';
import usePagedRows from '../../usePagedRows';
import { IconButton, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormHelperText, TextField, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import { Edit, Delete } from '@mui/icons-material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { useNotify, useConfirm } from '../../Component/Feedback';
import AdminNavbar from '../../Component/AdminNavbar';
import { format, parse, parseISO, isValid } from 'date-fns';
import SideLayout from '../../Component/SideLayout';

const toRow = (dl) => ({
    ...dl,
    username: dl.username || 'Unknown',
    issue_date: dl.issue_date ? format(parseISO(dl.issue_date), 'dd/MM/yyyy') : 'N/A',
    expiry_date: dl.expiry_date ? format(parseISO(dl.expiry_date), 'dd/MM/yyyy') : 'N/A'
});

const ManageDL = () => {
    const { rows: dlApplications, reload: fetchDlApplications, grid } = usePagedRows('/driving_license', { toRow, errorMessage: 'Could not load driving licenses.' });
    const [open, setOpen] = useState(false);
    const [formData, setFormData] = useState({ 
        user_id: '', 
        contact_no: '', 
        state: '', 
        llr_no: '', 
        expiry_date: '', 
        status: 'Active' 
    });
    const [isEditing, setIsEditing] = useState(false);
    const [editDlId, setEditDlId] = useState(null);
    const [users, setUsers] = useState([]);
    const notify = useNotify();
    const confirm = useConfirm();
    const [errors, setErrors] = useState({ 
        user_id: '', 
        contact_no: '', 
        state: '', 
        llr_no: '', 
        expiry_date: '', 
        status: '' 
    });
    const [touched, setTouched] = useState({ 
        user_id: false, 
        contact_no: false, 
        state: false, 
        llr_no: false, 
        expiry_date: false, 
        status: false 
    });

    const validateForm = () => {
        let valid = true;
        let newErrors = { 
            user_id: '', 
            contact_no: '', 
            state: '', 
            llr_no: '', 
            expiry_date: '', 
            status: '' 
        };
        
        if (!formData.user_id) {
            newErrors.user_id = 'User is required';
            valid = false;
        }
        if (!formData.contact_no) {
            newErrors.contact_no = 'Contact Number is required';
            valid = false;
        }
        if (!formData.state) {
            newErrors.state = 'State is required';
            valid = false;
        }
        if (!formData.llr_no) {
            newErrors.llr_no = 'LLR Number is required';
            valid = false;
        }
        if (!formData.expiry_date) {
            newErrors.expiry_date = 'Expiry Date is required';
            valid = false;
        }
        if (!formData.status) {
            newErrors.status = 'Status is required';
            valid = false;
        }
        
        setErrors(newErrors);
        return valid;
    };

    useEffect(() => {
        api.get('/auth/users')
            .then((response) => setUsers(response.data))
            .catch((error) => notify.error(apiErrorMessage(error, 'Could not load the list of users.')));
    }, [notify]);

    const handleOpen = () => {
        setIsEditing(false);
        setFormData({ 
            user_id: '', 
            contact_no: '', 
            state: '', 
            llr_no: '', 
            expiry_date: '', 
            status: 'Active' 
        });
        setTouched({
            user_id: false,
            contact_no: false,
            state: false,
            llr_no: false,
            expiry_date: false,
            status: false
        });
        setOpen(true);
    };

    const handleClose = () => {
        setOpen(false);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));

        let newErrors = { ...errors };
        if (name === 'user_id' && !value) {
            newErrors.user_id = 'User is required';
        } else if (name === 'user_id') {
            newErrors.user_id = '';
        }
        
        if (name === 'contact_no' && !value) {
            newErrors.contact_no = 'Contact Number is required';
        } else if (name === 'contact_no') {
            newErrors.contact_no = '';
        }
        
        if (name === 'state' && !value) {
            newErrors.state = 'State is required';
        } else if (name === 'state') {
            newErrors.state = '';
        }
        
        if (name === 'llr_no' && !value) {
            newErrors.llr_no = 'LLR Number is required';
        } else if (name === 'llr_no') {
            newErrors.llr_no = '';
        }
        
        if (name === 'expiry_date' && !value) {
            newErrors.expiry_date = 'Expiry Date is required';
        } else if (name === 'expiry_date') {
            newErrors.expiry_date = '';
        }

        if (name === 'status' && !value) {
            newErrors.status = 'Status is required';
        } else if (name === 'status') {
            newErrors.status = '';
        }
        
        setErrors(newErrors);
    };

    const handleBlur = (field) => {
        setTouched({ ...touched, [field]: true });
        
        let newErrors = { ...errors };
        if (field === 'user_id' && !formData.user_id) {
            newErrors.user_id = 'User is required';
        }
        
        if (field === 'contact_no' && !formData.contact_no) {
            newErrors.contact_no = 'Contact Number is required';
        }
        
        if (field === 'state' && !formData.state) {
            newErrors.state = 'State is required';
        }
        
        if (field === 'llr_no' && !formData.llr_no) {
            newErrors.llr_no = 'LLR Number is required';
        }
        
        if (field === 'expiry_date' && !formData.expiry_date) {
            newErrors.expiry_date = 'Expiry Date is required';
        }
        
        if (field === 'status' && !formData.status) {
            newErrors.status = 'Status is required';
        }
        
        setErrors(newErrors);
    };

    const generateDrivingLicenseNo = () => {
        const randomDigits = Math.floor(Math.random() * 10 ** 13).toString().padStart(13, '0');
        return `KA${randomDigits}`;
    };

    const handleSubmit = async () => {
        setTouched({ 
            user_id: true, 
            contact_no: true, 
            state: true, 
            llr_no: true, 
            expiry_date: true, 
            status: true 
        });
        
        if (!validateForm()) return;
        
        try {
            if (isEditing) {
                await api.put(`/driving_license/${editDlId}`, formData);
            } else {
                const newFormData = { 
                    ...formData, 
                    driving_license_no: generateDrivingLicenseNo() 
                };
                await api.post('/driving_license', newFormData);
            }
            notify.success(isEditing ? 'Driving license updated.' : 'Driving license added.');
            fetchDlApplications();
            handleClose();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not save the driving license.'));
        }
    };

    const toInputDate = (displayDate) => {
        const date = parse(displayDate || '', 'dd/MM/yyyy', new Date());
        return isValid(date) ? format(date, 'yyyy-MM-dd') : '';
    };

    const handleEdit = (dl_id) => {
        const application = dlApplications.find((a) => a.dl_id === dl_id);
        setFormData({
            user_id: application.user_id,
            driving_license_no: application.driving_license_no,
            contact_no: application.contact_no,
            state: application.state,
            llr_no: application.llr_no,
            // The grid shows dd/MM/yyyy; the date input and the API need yyyy-MM-dd
            expiry_date: toInputDate(application.expiry_date),
            status: application.status
        });
        setEditDlId(dl_id);
        setIsEditing(true);
        setOpen(true);
    };

    const handleDelete = async (dl_id) => {
        const dl = dlApplications.find((a) => a.dl_id === dl_id);
        const ok = await confirm({
            title: `Delete driving license ${dl?.driving_license_no || ''}?`,
            message: 'This cannot be undone.',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        try {
            await api.delete(`/driving_license/${dl_id}`);
            notify.success('Driving license deleted.');
            fetchDlApplications();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not delete the driving license.'));
        }
    };

    const columns = [
        { field: 'dl_id', headerName: 'ID', width: 70 },
        { field: 'username', headerName: 'User', width: 130 },
        { field: 'driving_license_no', headerName: 'License Number', width: 180 },
        { field: 'contact_no', headerName: 'Contact', width: 120 },
        { field: 'state', headerName: 'State', width: 100 },
        { field: 'llr_no', headerName: 'LLR Number', width: 130 },
        { field: 'status', headerName: 'Status', width: 100 },
        { field: 'issue_date', headerName: 'Issue Date', width: 120 },
        { field: 'expiry_date', headerName: 'Expiry Date', width: 120 },
        {
            field: 'actions',
            headerName: 'Actions',
            sortable: false,
            width: 120,
            renderCell: (params) => (
                <>
                    <IconButton onClick={() => handleEdit(params.row.dl_id)} color="primary" aria-label={`Edit license ${params.row.driving_license_no}`}>
                        <Edit />
                    </IconButton>
                    <IconButton onClick={() => handleDelete(params.row.dl_id)} color="secondary" aria-label={`Delete license ${params.row.driving_license_no}`}>
                        <Delete />
                    </IconButton>
                </>
            ),
        },
    ];

    return (
        <SideLayout navbar={<AdminNavbar />} tinted>
                <h2>Manage Driving Licenses</h2>
                <Button variant="contained" color="primary" onClick={handleOpen} style={{ marginBottom: '10px' }}>
                    Add Driving License
                </Button>
                <PagedGrid table={grid} searchLabel="Search name, license, LLR or status" columns={columns} getRowId={(row) => row.dl_id} />

                <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
                    <DialogTitle>{isEditing ? 'Edit Driving License' : 'Add Driving License'}</DialogTitle>
                    <DialogContent>
                        <FormControl fullWidth margin="dense" error={touched.user_id && Boolean(errors.user_id)}>
                            <InputLabel id="dl-user-label">User</InputLabel>
                            <Select labelId="dl-user-label"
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
                        
                        <TextField
                            margin="dense"
                            name="contact_no"
                            label="Contact Number"
                            fullWidth
                            required
                            error={touched.contact_no && Boolean(errors.contact_no)}
                            helperText={touched.contact_no && errors.contact_no}
                            value={formData.contact_no || ''}
                            onChange={handleChange}
                            onBlur={() => handleBlur('contact_no')}
                        />
                        
                        <TextField
                            margin="dense"
                            name="state"
                            label="State"
                            fullWidth
                            required
                            error={touched.state && Boolean(errors.state)}
                            helperText={touched.state && errors.state}
                            value={formData.state || ''}
                            onChange={handleChange}
                            onBlur={() => handleBlur('state')}
                        />
                        
                        <TextField
                            margin="dense"
                            name="llr_no"
                            label="LLR Number"
                            fullWidth
                            required
                            error={touched.llr_no && Boolean(errors.llr_no)}
                            helperText={touched.llr_no && errors.llr_no}
                            value={formData.llr_no || ''}
                            onChange={handleChange}
                            onBlur={() => handleBlur('llr_no')}
                        />
                        
                        <TextField
                            margin="dense"
                            name="expiry_date"
                            label="Expiry Date"
                            type="date"
                            fullWidth
                            required
                            error={touched.expiry_date && Boolean(errors.expiry_date)}
                            helperText={touched.expiry_date && errors.expiry_date}
                            InputLabelProps={{
                                shrink: true,
                            }}
                            value={formData.expiry_date || ''}
                            onChange={handleChange}
                            onBlur={() => handleBlur('expiry_date')}
                        />
                        
                        <FormControl fullWidth margin="dense" required error={touched.status && Boolean(errors.status)}>
                            <InputLabel id="dl-status-label">Status</InputLabel>
                            <Select labelId="dl-status-label"
                                name="status"
                                value={formData.status || 'Active'}
                                onChange={handleChange}
                                onBlur={() => handleBlur('status')}
                            >
                                <MenuItem value="Active">Active</MenuItem>
                                <MenuItem value="Expired">Expired</MenuItem>
                                <MenuItem value="Revoked">Revoked</MenuItem>
                            </Select>
                            {touched.status && errors.status && (
                                <FormHelperText>{errors.status}</FormHelperText>
                            )}
                        </FormControl>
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

export default ManageDL;