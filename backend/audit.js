// The audit log: who changed which record, and what changed.
//
// Every entry is written in the same transaction as the change it describes, so
// there is never a change without an entry or an entry for a change that failed.
// Passwords and reset codes are never recorded, only that they changed.
const db = require('./db');

const count = async (conn, sql, params) => Number((await conn.query(sql, params))[0][0].n);

/* label:    how the record is named in the log
   cascade:  what the database deletes along with it (ON DELETE CASCADE) */
const ENTITIES = {
    user: {
        table: 'users',
        key: 'user_id',
        label: (r) => `${r.name} (${r.email})`,
        cascade: async (conn, r) => ({
            learner_license: await count(conn, 'SELECT COUNT(*) AS n FROM learner_licenses WHERE user_id = ?', [r.user_id]),
            driving_test: await count(
                conn,
                'SELECT COUNT(*) AS n FROM driving_test dt JOIN learner_licenses ll ON ll.ll_id = dt.learner_id WHERE ll.user_id = ?',
                [r.user_id]
            ),
            driving_license: await count(
                conn,
                `SELECT COUNT(*) AS n FROM driving_licenses
                 WHERE user_id = ? OR llr_no IN (SELECT LLR_no FROM learner_licenses WHERE user_id = ?)`,
                [r.user_id, r.user_id]
            ),
            vehicle: await count(conn, 'SELECT COUNT(*) AS n FROM vehicles WHERE owner_id = ?', [r.user_id]),
        }),
    },
    learner_license: {
        table: 'learner_licenses',
        key: 'll_id',
        label: (r) => r.LLR_no,
        cascade: async (conn, r) => ({
            driving_test: await count(conn, 'SELECT COUNT(*) AS n FROM driving_test WHERE learner_id = ?', [r.ll_id]),
            driving_license: await count(conn, 'SELECT COUNT(*) AS n FROM driving_licenses WHERE llr_no = ?', [r.LLR_no]),
        }),
    },
    driving_license: { table: 'driving_licenses', key: 'dl_id', label: (r) => r.driving_license_no },
    vehicle: { table: 'vehicles', key: 'vehicle_id', label: (r) => r.vehicle_number },
    driving_test: { table: 'driving_test', key: 'test_id', label: (r) => `Test on ${r.test_date}` },
    export: {}, // a CSV download, not a table
};

const ACTIONS = ['created', 'updated', 'deleted', 'password_changed', 'password_reset', 'exported'];

const inTransaction = async (fn) => {
    const conn = await db.promise().getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (err) {
        await conn.rollback().catch(() => {});
        throw err;
    } finally {
        conn.release();
    }
};

/* Add an entry using the caller's transaction. `actor` is req.user. */
const record = async (conn, actor, { action, entity, id = null, label, details = null }) => {
    const [[who]] = await conn.query('SELECT name, email, role FROM users WHERE user_id = ?', [actor.user_id]);
    await conn.query('INSERT INTO audit_log SET ?', {
        actor_id: actor.user_id,
        actor_name: who?.name ?? null,
        actor_email: who?.email ?? null,
        actor_role: who?.role ?? actor.role ?? null,
        action,
        entity,
        entity_id: id,
        label,
        details: details && JSON.stringify(details),
    });
};

const text = (v) => (v === null || v === undefined ? '' : String(v));

/* { field: [from, to] } for the fields in `after` that differ from `before` */
const diff = (before, after) =>
    Object.fromEntries(
        Object.entries(after)
            .filter(([field, value]) => text(before[field]) !== text(value))
            .map(([field, value]) => [field, [before[field] ?? null, value ?? null]])
    );

const findForUpdate = async (conn, entity, id) => {
    const { table, key } = ENTITIES[entity];
    const [[row]] = await conn.query('SELECT * FROM ?? WHERE ?? = ? FOR UPDATE', [table, key, id]);
    return row;
};

/* Insert a record and log it. Returns the new id. `values` keys are column names
   chosen by the route, never taken from the request. */
const create = (actor, entity, values, details) =>
    inTransaction(async (conn) => {
        const { table, label } = ENTITIES[entity];
        const [{ insertId }] = await conn.query('INSERT INTO ?? SET ?', [table, values]);
        // actor null: people registering themselves
        await record(conn, actor || { user_id: insertId }, { action: 'created', entity, id: insertId, label: label(values), details });
        return insertId;
    });

/* Update a record and log the fields that changed. Returns false if it doesn't exist.
   Saving without changing anything adds no entry. */
const update = (actor, entity, id, values) =>
    inTransaction(async (conn) => {
        const { table, key, label } = ENTITIES[entity];
        const before = await findForUpdate(conn, entity, id);
        if (!before) return false;

        await conn.query('UPDATE ?? SET ? WHERE ?? = ?', [table, values, key, id]);
        const changes = diff(before, values);
        if (Object.keys(changes).length) {
            await record(conn, actor, { action: 'updated', entity, id: before[key], label: label(before), details: { changes } });
        }
        return true;
    });

/* Delete a record and log it, with how many related records went with it.
   Returns false if it doesn't exist. */
const remove = (actor, entity, id) =>
    inTransaction(async (conn) => {
        const { table, key, label, cascade } = ENTITIES[entity];
        const before = await findForUpdate(conn, entity, id);
        if (!before) return false;

        const related = Object.entries(cascade ? await cascade(conn, before) : {}).filter(([, n]) => n > 0);
        // Before the delete, so people deleting their own account are still named
        await record(conn, actor, {
            action: 'deleted',
            entity,
            id: before[key],
            label: label(before),
            details: related.length ? { alsoDeleted: Object.fromEntries(related) } : null,
        });
        await conn.query('DELETE FROM ?? WHERE ?? = ?', [table, key, id]);
        return true;
    });

module.exports = { ENTITIES, ACTIONS, inTransaction, record, diff, create, update, remove };
