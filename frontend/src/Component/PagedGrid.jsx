import { TextField } from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';

/* A search box and a data grid that load one page at a time. `table` is `grid` from usePagedRows. */
const PagedGrid = ({ table, searchLabel, height = 500, ...props }) => (
  <>
    <TextField
      size="small"
      type="search"
      label={searchLabel}
      value={table.search}
      onChange={(e) => table.setSearch(e.target.value)}
      sx={{ display: 'block', mt: 1, mb: 1.5, maxWidth: 360 }}
      fullWidth
    />
    <div style={{ height, width: '100%' }}>
      <DataGrid
        rows={table.rows}
        rowCount={table.total}
        loading={table.loading}
        paginationMode="server"
        paginationModel={table.paging}
        onPaginationModelChange={table.setPaging}
        pageSizeOptions={[10, 25, 50, 100]}
        sortingMode="server"
        sortModel={table.sortModel}
        onSortModelChange={table.setSortModel}
        disableColumnFilter // it would only filter the page on screen; the search box covers every page
        disableRowSelectionOnClick
        {...props}
      />
    </div>
  </>
);

export default PagedGrid;
