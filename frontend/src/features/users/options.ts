/**
 * Option lists for the "Editar usuario" selects.
 *
 * The client's Miro diagram only gives the column types (varchar), not the allowed values, so these
 * are EDITABLE DEFAULTS pending the client's confirmation (see README › Open questions). Codes are
 * stored; labels live in i18n (users.options.*). Add or remove a code here and in both locales.
 */

/** ABO / Rh groups. Stored as written (fits Miro tipo_sangre varchar(10)). */
export const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const

/** Civil status as recorded by Ecuador's Registro Civil. */
export const MARITAL_STATUSES = ['single', 'married', 'civil_union', 'divorced', 'widowed'] as const

/** Bank account types used for salary transfers. */
export const ACCOUNT_TYPES = ['savings', 'checking'] as const

/** Highest education level completed. */
export const EDUCATION_LEVELS = ['none', 'primary', 'secondary', 'technical', 'university', 'postgraduate'] as const

/**
 * Banks offered in "Seleccionar Banco". Stored as the bank's name (Miro banco_pago varchar(100)), so
 * the list can change without touching saved data; "Otra institución" lets TH type any other entity
 * (cooperativas, mutualistas). Editable default pending the client's confirmation.
 */
export const BANKS = [
  'Banco Pichincha',
  'Banco Guayaquil',
  'Banco del Pacífico',
  'Produbanco',
  'Banco Internacional',
  'Banco Bolivariano',
  'Banco del Austro',
  'Banco General Rumiñahui',
  'Banco de Loja',
  'Banco de Machala',
  'Banco Solidario',
  'Banco ProCredit',
  'Banco Diners Club',
  'BanEcuador',
] as const

/** Emergency contact relationship ("Parentesco", Miro relacion_cont_emer varchar(20)). */
export const RELATIONSHIPS = ['father', 'mother', 'spouse', 'partner', 'son', 'daughter', 'sibling', 'grandparent', 'relative', 'friend', 'other'] as const

/** "Trabajo Cónyuge": does the spouse work? Not in the Miro diagram; taken from the Figma design. */
export const YES_NO = ['yes', 'no'] as const

/** "Número de Hijos": each child gets its own "Información de Hijo - N" block. */
export const MAX_CHILDREN = 30

/** Person files uploaded with "Cargar Archivos" (contracts, ID copies, certificates). */
export const MAX_PERSON_DOCUMENTS = 20

export type BloodType = (typeof BLOOD_TYPES)[number]
export type MaritalStatus = (typeof MARITAL_STATUSES)[number]
export type AccountType = (typeof ACCOUNT_TYPES)[number]
export type EducationLevel = (typeof EDUCATION_LEVELS)[number]
export type Relationship = (typeof RELATIONSHIPS)[number]

/** Marital statuses for which the spouse fields are relevant. */
export const HAS_SPOUSE: readonly string[] = ['married', 'civil_union']

/** Birth certificates and person files: same limits as the Novedades attachments. */
export const DOCUMENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
