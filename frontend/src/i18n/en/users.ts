import type usersEs from '../es/users'

const users: typeof usersEs = {
  toolbar: { label: 'User actions', add: 'Add User', delete: 'Delete User', download: 'Download List' },
  search: 'Search user',
  filters: { role: 'User Role' },
  roles: { admin: 'Admin', th: 'HR', operativo: 'Operational' },
  columns: { select: 'Select', firstName: 'First Name', lastName: 'Last Name', cedula: 'ID', role: 'Type', hireDate: 'Hire Date', edit: 'Edit' },
  selectRow: 'Select {{name}}',
  editRow: 'Edit {{name}}',
  loadError: 'Users could not be loaded.',
  empty: 'No users match the search.',
  synced: 'Users synced.',
  created: 'User created.',
  updated: 'User updated.',
  deleted_one: '{{count}} user deleted.',
  deleted_other: '{{count}} users deleted.',
  confirmDelete_one: '{{count}} user will be deleted. This cannot be undone.',
  confirmDelete_other: '{{count}} users will be deleted. This cannot be undone.',
  form: {
    createTitle: 'Add user',
    editTitle: 'Edit user',
    personal: 'Personal data',
    work: 'Employment data',
    email: 'E-mail',
    emailRequired: 'Admin and HR users need an e-mail to sign in.',
    roleHint: 'Admin and HR can sign in to the portal.',
    cedulaInvalid: 'Enter a valid Ecuadorian ID (10 digits).',
    hireFuture: 'The hire date cannot be in the future.',
    salaryInvalid: 'Enter a valid salary.',
    active: 'Active user',
  },
}

export default users
