import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Snackbar } from '@mui/material';

/* App-wide feedback in place of window.alert / window.confirm:
     const notify = useNotify();   notify.success('Saved'); notify.error('Could not save');
     const confirm = useConfirm(); if (await confirm({ title: 'Delete user?' })) { ... }
   The provider sits above the routes, so a message survives navigating to another page. */

const NotifyContext = createContext(null);
const ConfirmContext = createContext(null);

export const FeedbackProvider = ({ children }) => {
  const [toast, setToast] = useState(null); // { message, severity, key }
  const [dialog, setDialog] = useState(null); // { title, message, confirmLabel, danger }
  const resolveRef = useRef(null);

  const show = useCallback((severity) => (message) => setToast({ message, severity, key: Date.now() }), []);
  const notify = useRef({
    success: show('success'),
    error: show('error'),
    info: show('info'),
    warning: show('warning'),
  }).current;

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        resolveRef.current = resolve;
        setDialog({ confirmLabel: 'Confirm', danger: false, ...options });
      }),
    []
  );

  const answer = (value) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setDialog(null);
  };

  return (
    <NotifyContext.Provider value={notify}>
      <ConfirmContext.Provider value={confirm}>
        {children}

        <Snackbar
          key={toast?.key}
          open={Boolean(toast)}
          autoHideDuration={toast?.severity === 'error' ? 8000 : 4000}
          onClose={(_, reason) => reason !== 'clickaway' && setToast(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        >
          {toast ? (
            <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} sx={{ width: '100%' }}>
              {toast.message}
            </Alert>
          ) : undefined}
        </Snackbar>

        <Dialog open={Boolean(dialog)} onClose={() => answer(false)} aria-labelledby="confirm-title">
          <DialogTitle id="confirm-title">{dialog?.title}</DialogTitle>
          {dialog?.message && (
            <DialogContent>
              <DialogContentText>{dialog.message}</DialogContentText>
            </DialogContent>
          )}
          <DialogActions>
            <Button onClick={() => answer(false)}>Cancel</Button>
            <Button onClick={() => answer(true)} color={dialog?.danger ? 'error' : 'primary'} variant="contained" autoFocus>
              {dialog?.confirmLabel}
            </Button>
          </DialogActions>
        </Dialog>
      </ConfirmContext.Provider>
    </NotifyContext.Provider>
  );
};

export const useNotify = () => useContext(NotifyContext);
export const useConfirm = () => useContext(ConfirmContext);
