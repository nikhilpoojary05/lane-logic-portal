import { useState } from 'react';
import PagedGrid from '../../Component/PagedGrid';
import usePagedRows from '../../usePagedRows';
import { IconButton, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import { Edit, Delete } from '@mui/icons-material';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import { useNotify, useConfirm } from '../../Component/Feedback';
import AdminNavbar from '../../Component/AdminNavbar';
import SideLayout from '../../Component/SideLayout';

const ManageUsers = () => {
  const { rows: users, reload: fetchUsers, grid } = usePagedRows('/auth/users', { errorMessage: 'Could not load users.' });
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', password: '', role: 'User' });
  const [isEditing, setIsEditing] = useState(false);
  const [editUserId, setEditUserId] = useState(null);
  const [errors, setErrors] = useState({});
  const notify = useNotify();
  const confirm = useConfirm();

  const validateForm = () => {
    let tempErrors = {};
    if (!formData.name.trim()) tempErrors.name = 'Name is required';
    if (!formData.email.trim()) tempErrors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) tempErrors.email = 'Invalid email format';
    if (!isEditing && !formData.password.trim()) tempErrors.password = 'Password is required';
    setErrors(tempErrors);
    return Object.keys(tempErrors).length === 0;
  };

  const handleOpen = () => {
    setIsEditing(false);
    setFormData({ name: '', email: '', password: '', role: 'User' });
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

  const handleSubmit = async () => {
    if (!validateForm()) return;
    try {
      if (isEditing) {
        await api.put(`/auth/users/${editUserId}`, formData);
      } else {
        await api.post('/auth/users', formData);
      }
      notify.success(isEditing ? 'User updated.' : 'User created.');
      fetchUsers();
      handleClose();
    } catch (error) {
      notify.error(apiErrorMessage(error, 'Could not save the user.'));
    }
  };

  const handleEdit = (user_id) => {
    const user = users.find((user) => user.user_id === user_id);
    setFormData({ name: user.name, email: user.email, password: '', role: user.role });
    setEditUserId(user_id);
    setIsEditing(true);
    setErrors({});
    setOpen(true);
  };

  const handleDelete = async (user_id) => {
    const user = users.find((u) => u.user_id === user_id);
    const ok = await confirm({
      title: `Delete ${user?.name || 'this user'}?`,
      message: 'Their learner licenses, driving licenses, vehicles and test records are deleted too. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/auth/users/${user_id}`);
      notify.success('User deleted.');
      fetchUsers();
    } catch (error) {
      notify.error(apiErrorMessage(error, 'Could not delete the user.'));
    }
  };

  const columns = [
    { field: 'user_id', headerName: 'ID', width: 90 },
    { field: 'name', headerName: 'Name', width: 200 },
    { field: 'email', headerName: 'Email', width: 250 },
    { field: 'role', headerName: 'Role', width: 150 },
    {
      field: 'actions',
      headerName: 'Actions',
      sortable: false,
      width: 150,
      renderCell: (params) => (
        <>
          <IconButton onClick={() => handleEdit(params.row.user_id)} color="primary" aria-label={`Edit ${params.row.name}`}>
            <Edit />
          </IconButton>
          <IconButton onClick={() => handleDelete(params.row.user_id)} color="secondary" aria-label={`Delete ${params.row.name}`}>
            <Delete />
          </IconButton>
        </>
      ),
    },
  ];

  return (
    <SideLayout navbar={<AdminNavbar />} tinted>
        <h2>Manage Users</h2>
        <Button variant="contained" color="primary" onClick={handleOpen} style={{ marginBottom: '10px' }}>
          Add User
        </Button>
        <PagedGrid table={grid} searchLabel="Search name, email or role" columns={columns} getRowId={(row) => row.user_id} />

        <Dialog open={open} onClose={handleClose}>
          <DialogTitle>{isEditing ? 'Edit User' : 'Add User'}</DialogTitle>
          <DialogContent>
            <TextField
              margin="dense"
              label="Name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              fullWidth
              required
              error={!!errors.name}
              helperText={errors.name}
            />
            <TextField
              margin="dense"
              label="Email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              fullWidth
              required
              error={!!errors.email}
              helperText={errors.email}
            />
            {!isEditing && (
              <TextField
                margin="dense"
                label="Password"
                name="password"
                type="password"
                value={formData.password}
                onChange={handleChange}
                fullWidth
                required
                error={!!errors.password}
                helperText={errors.password}
              />
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={handleClose} color="secondary">Cancel</Button>
            <Button onClick={handleSubmit} color="primary">{isEditing ? 'Update' : 'Add'}</Button>
          </DialogActions>
        </Dialog>
    </SideLayout>
  );
};

export default ManageUsers;
