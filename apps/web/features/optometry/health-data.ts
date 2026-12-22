export const binocularFields = [
    { name: 'coverDistance', label: 'Cover test — distance' },
    { name: 'coverNear', label: 'Cover test — near' },
    { name: 'nearPoint', label: 'Near point of convergence', hint: 'Include units and break/recovery if recorded.' },
    { name: 'stereopsis', label: 'Stereopsis', hint: 'Include the test and units if recorded.' },
    { name: 'colourVision', label: 'Colour vision' },
    { name: 'contrast', label: 'Contrast sensitivity' },
    { name: 'notes', label: 'Other binocular vision findings' },
] as const;

export const ocularNotes = [
    { name: 'anterior', label: 'External & anterior segment' },
    { name: 'opticNerve', label: 'Optic nerve / disc' },
    { name: 'retina', label: 'Retina / posterior segment' },
] as const;

export const pressureFields = [
    { name: 'iop', label: 'IOP (mmHg)' },
    { name: 'iopMethod', label: 'IOP method' },
    { name: 'iopTime', label: 'IOP time (clinic local)' },
] as const;

export const ocularFields = [...ocularNotes, ...pressureFields];
export type BinocularField = (typeof binocularFields)[number]['name'];
type OcularField = (typeof ocularFields)[number]['name'];
type Eye = 'right' | 'left';

export type BinocularDraft = Record<BinocularField, string>;
export type SavedBinocular = Record<BinocularField, string | null>;
export type OcularDraft = { eye: Eye; notExamined: boolean } & Record<OcularField, string>;
export type SavedOcular = { eye: Eye; notExamined: boolean; iopHundredths: number | null } & Record<
    Exclude<OcularField, 'iop'>,
    string | null
>;

export function binocularDraft(saved: SavedBinocular) {
    return Object.fromEntries(binocularFields.map(({ name }) => [name, saved[name] ?? ''])) as BinocularDraft;
}

export function ocularDraft(eye: Eye, saved?: Partial<SavedOcular>): OcularDraft {
    return {
        eye,
        notExamined: saved?.notExamined ?? false,
        anterior: saved?.anterior ?? '',
        opticNerve: saved?.opticNerve ?? '',
        retina: saved?.retina ?? '',
        iop: saved?.iopHundredths == null ? '' : String(saved.iopHundredths / 100),
        iopMethod: saved?.iopMethod ?? '',
        iopTime: saved?.iopTime ?? '',
    };
}
