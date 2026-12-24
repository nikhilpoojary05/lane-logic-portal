import { useState, useEffect, useCallback } from 'react';
import PagedGrid from '../../Component/PagedGrid';
import usePagedRows from '../../usePagedRows';
import { Autocomplete, IconButton, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import { Edit, Delete } from '@mui/icons-material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { useNotify, useConfirm } from '../../Component/Feedback';
import SideLayout from '../../Component/SideLayout';

/* Vehicle management, shared by Admin and Staff; each passes its own sidebar. */
const ManageVehicles = ({ navbar }) => {
    const { rows: vehicles, reload: fetchVehicles, grid } = usePagedRows('/vehicles', { errorMessage: 'Could not load vehicles.' });
    const [owners, setOwners] = useState([]);
    const [open, setOpen] = useState(false);
    const [formData, setFormData] = useState({ 
        owner_id: '', 
        vehicle_number: '', 
        model: '', 
        color: '', 
        chassis_number: '', 
        vehicle_type: '' 
    });
    const [errors, setErrors] = useState({});
    const [isEditing, setIsEditing] = useState(false);
    const [editVehicleId, setEditVehicleId] = useState(null);
    const notify = useNotify();
    const confirm = useConfirm();

    const fetchUsers = useCallback(async () => {
        try {
            const response = await api.get('/auth/users');
            setOwners(response.data);
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not load the list of owners.'));
        }
    }, [notify]);

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    const handleOpen = () => {
        setIsEditing(false);
        setFormData({ 
            owner_id: '', 
            vehicle_number: '', 
            model: '', 
            color: '', 
            chassis_number: '', 
            vehicle_type: '' 
        });
        setErrors({});
        setOpen(true);
    };

    const handleClose = () => {
        setOpen(false);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const validateForm = () => {
        let newErrors = {};

        if (!formData.owner_id && !isEditing) newErrors.owner_id = 'Owner is required';
        if (!formData.vehicle_number) newErrors.vehicle_number = 'Vehicle number is required';
        else if (!/^[A-Za-z0-9\s]+$/.test(formData.vehicle_number)) newErrors.vehicle_number = 'Invalid vehicle number';

        if (!formData.model) newErrors.model = 'Model is required';

        if (!formData.vehicle_type) newErrors.vehicle_type = 'Vehicle type is required';

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validateForm()) return;

        try {
            if (isEditing) {
                // Send update request - matching the backend route format
                await api.put(`/vehicles/${editVehicleId}`, {
                    vehicle_number: formData.vehicle_number,
                    model: formData.model,
                    vehicle_type: formData.vehicle_type,
                    chassis_number: formData.chassis_number,
                    color: formData.color
                });
            } else {
                // Add new vehicle
                await api.post('/vehicles', {
                    owner_id: formData.owner_id,
                    vehicle_number: formData.vehicle_number,
                    model: formData.model,
                    vehicle_type: formData.vehicle_type,
                    chassis_number: formData.chassis_number,
                    color: formData.color
                });
            }
            notify.success(isEditing ? 'Vehicle updated.' : 'Vehicle added.');
            fetchVehicles();
            handleClose();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not save the vehicle.'));
        }
    };

    const handleEdit = (vehicle_id) => {
        const vehicle = vehicles.find((v) => v.vehicle_id === vehicle_id);
        if (!vehicle) {
            console.error('Vehicle not found:', vehicle_id);
            return;
        }
        
        setFormData({ 
            owner_id: vehicle.owner_id || '', 
            vehicle_number: vehicle.vehicle_number || '', 
            model: vehicle.model || '', 
            color: vehicle.color || '', 
            chassis_number: vehicle.chassis_number || '', 
            vehicle_type: vehicle.vehicle_type || '' 
        });
        
        setEditVehicleId(vehicle_id);
        setIsEditing(true);
        setErrors({});
        setOpen(true);
    };

    const handleDelete = async (vehicle_id) => {
        const vehicle = vehicles.find((v) => v.vehicle_id === vehicle_id);
        const ok = await confirm({
            title: `Delete vehicle ${vehicle?.vehicle_number || ''}?`,
            message: 'This cannot be undone.',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!ok) return;
        try {
            await api.delete(`/vehicles/${vehicle_id}`);
            notify.success('Vehicle deleted.');
            fetchVehicles();
        } catch (error) {
            notify.error(apiErrorMessage(error, 'Could not delete the vehicle.'));
        }
    };

    const columns = [
        { field: 'vehicle_id', headerName: 'ID', width: 90 },
        { field: 'owner_name', headerName: 'Owner', width: 150, valueGetter: (value) => value || 'Unknown' },
        { field: 'vehicle_number', headerName: 'Vehicle Number', width: 150 },
        { field: 'model', headerName: 'Model', width: 150 },
        { field: 'vehicle_type', headerName: 'Vehicle Type', width: 150 },
        { field: 'color', headerName: 'Color', width: 150 },
        { field: 'chassis_number', headerName: 'Chassis Number', width: 150 },
        {
            field: 'actions',
            headerName: 'Actions',
            sortable: false,
            width: 150,
            renderCell: (params) => (
                <>
                    <IconButton onClick={() => handleEdit(params.row.vehicle_id)} color="primary" aria-label={`Edit vehicle ${params.row.vehicle_number}`}>
                        <Edit />
                    </IconButton>
                    <IconButton onClick={() => handleDelete(params.row.vehicle_id)} color="secondary" aria-label={`Delete vehicle ${params.row.vehicle_number}`}>
                        <Delete />
                    </IconButton>
                </>
            ),
        },
    ];

    return (
        <SideLayout navbar={navbar} tinted>
                <h2>Manage Vehicles</h2>
                <Button variant="contained" color="primary" onClick={handleOpen} style={{ marginBottom: '10px' }}>
                    Add Vehicle
                </Button>
                <PagedGrid table={grid} searchLabel="Search owner, number, model or color" height={600} columns={columns} getRowId={(row) => row.vehicle_id} />

                <Dialog open={open} onClose={handleClose}>
                    <DialogTitle>{isEditing ? 'Edit Vehicle' : 'Add Vehicle'}</DialogTitle>
                    <DialogContent>
                        {!isEditing && (
                            <Autocomplete
                                fullWidth
                                options={owners}
                                getOptionLabel={(option) => option.name || ''}
                                value={owners.find((owner) => owner.user_id === formData.owner_id) || null}
                                onChange={(event, newValue) => {
                                    handleChange({ target: { name: "owner_id", value: newValue ? newValue.user_id : "" } });
                                }}
                                renderInput={(params) => (
                                    <TextField 
                                        {...params} 
                                        label="Owner" 
                                        margin="dense" 
                                        error={!!errors.owner_id} 
                                        helperText={errors.owner_id}
                                    />
                                )}
                            />
                        )}

                        <TextField
                            margin="dense"
                            label="Vehicle Number"
                            name="vehicle_number"
                            value={formData.vehicle_number}
                            onChange={handleChange}
                            fullWidth
                            required
                            error={!!errors.vehicle_number}
                            helperText={errors.vehicle_number}
                        />

                        <TextField
                            margin="dense"
                            label="Model"
                            name="model"
                            value={formData.model}
                            onChange={handleChange}
                            fullWidth
                            required
                            error={!!errors.model}
                            helperText={errors.model}
                        />

                        <FormControl fullWidth margin="dense" error={!!errors.vehicle_type}>
                            <InputLabel id="vehicle-vehicle-type-label">Vehicle Type</InputLabel>
                            <Select labelId="vehicle-vehicle-type-label"
                                name="vehicle_type"
                                value={formData.vehicle_type}
                                onChange={handleChange}
                                label="Vehicle Type"
                            >
                                <MenuItem value="Two Wheeler">Two Wheeler</MenuItem>
                                <MenuItem value="Four Wheeler">Four Wheeler</MenuItem>
                                <MenuItem value="Heavy Vehicle">Heavy Vehicle</MenuItem>
                            </Select>
                            {errors.vehicle_type && <p style={{ color: 'red', margin: '4px 0 0 14px' }}>{errors.vehicle_type}</p>}
                        </FormControl>

                        <TextField
                            margin="dense"
                            label="Color"
                            name="color"
                            value={formData.color}
                            onChange={handleChange}
                            fullWidth
                        />
                        
                        <TextField
                            margin='dense'
                            label='Chassis Number'
                            name='chassis_number'
                            value={formData.chassis_number}
                            onChange={handleChange}
                            fullWidth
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

export default ManageVehicles;