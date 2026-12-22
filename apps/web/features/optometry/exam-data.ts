import {
    binocularDraft,
    ocularDraft,
    type BinocularDraft,
    type OcularDraft,
    type SavedBinocular,
    type SavedOcular,
} from './health-data';

export const historyFields = [
    { name: 'chiefComplaint', label: 'Chief complaint', maxLength: 500 },
    { name: 'historyNotes', label: 'Symptoms and history notes', maxLength: 4000 },
    { name: 'visualNeeds', label: 'Visual needs', maxLength: 2000 },
] as const;

export const backgroundFields = [
    { name: 'ocularHistory', label: 'Ocular history', maxLength: 2000 },
    { name: 'medicalHistory', label: 'Medical history', maxLength: 2000 },
    { name: 'familyOcularHistory', label: 'Family ocular history', maxLength: 2000 },
    { name: 'medications', label: 'Medications', maxLength: 2000 },
    { name: 'allergies', label: 'Allergies', maxLength: 2000 },
] as const;

export const planFields = [
    { name: 'assessment', label: 'Assessment', maxLength: 4000 },
    { name: 'plan', label: 'Plan and next steps', maxLength: 4000 },
    { name: 'advice', label: 'Advice given', maxLength: 4000 },
] as const;

export const noteFields = [...historyFields, ...backgroundFields, ...planFields];
type NoteName = (typeof noteFields)[number]['name'];
type DetailName = NoteName | 'recallDate';

export const readingKinds = [
    { value: 'unaided', label: 'Unaided acuity' },
    { value: 'previous', label: 'Previous correction' },
    { value: 'auto', label: 'Autorefractor' },
    { value: 'subjective', label: 'Subjective refraction' },
] as const;

export const eyes = [
    { value: 'right', label: 'Right eye (OD)' },
    { value: 'left', label: 'Left eye (OS)' },
] as const;

export const refractionFields = [
    { name: 'sphere', label: 'Sphere (D)' },
    { name: 'cylinder', label: 'Cylinder (D)' },
    { name: 'axis', label: 'Axis (°)' },
    { name: 'add', label: 'ADD (D)' },
] as const;

export const acuityFields = [
    { name: 'distanceAcuity', label: 'Distance acuity' },
    { name: 'nearAcuity', label: 'Near acuity' },
] as const;

export const measurementFields = [...refractionFields, ...acuityFields];
type MeasurementName = (typeof measurementFields)[number]['name'];
type ReadingKey = {
    kind: (typeof readingKinds)[number]['value'];
    eye: (typeof eyes)[number]['value'];
    notMeasured: boolean;
};

export type DraftReading = ReadingKey & Record<MeasurementName, string>;

export type SavedReading = ReadingKey & {
    sphereHundredths: number | null;
    cylinderHundredths: number | null;
    addHundredths: number | null;
    axis: number | null;
    distanceAcuity: string | null;
    nearAcuity: string | null;
};

export type Exam = Record<DetailName, string | null> & {
    history: string | null;
    findings: string | null;
    finalizedAt: string | null;
    version: number;
    readings: SavedReading[] | null;
    binocular: SavedBinocular;
    ocular: SavedOcular[] | null;
};

export type ExamDraft = Record<DetailName, string> & {
    examVersion: number;
    intent: 'draft' | 'finalize';
    readings: DraftReading[];
    binocular: BinocularDraft;
    ocular: OcularDraft[];
};

export function toDraft(exam: Exam): ExamDraft {
    const notes = Object.fromEntries(noteFields.map(({ name }) => [name, exam[name] ?? ''])) as Record<
        NoteName,
        string
    >;
    return {
        ...notes,
        recallDate: exam.recallDate ?? '',
        examVersion: exam.version,
        intent: 'draft',
        binocular: binocularDraft(exam.binocular),
        ocular: eyes.map(({ value }) =>
            ocularDraft(
                value,
                exam.ocular?.find(({ eye }) => eye === value),
            ),
        ),
        readings: readingKinds.flatMap(({ value: kind }) =>
            eyes.map(({ value: eye }) =>
                readingDraft(
                    kind,
                    eye,
                    exam.readings?.find((reading) => reading.kind === kind && reading.eye === eye),
                ),
            ),
        ),
    };
}

export function readingDraft(kind: ReadingKey['kind'], eye: ReadingKey['eye'], saved?: SavedReading): DraftReading {
    return {
        kind,
        eye,
        notMeasured: saved?.notMeasured ?? false,
        sphere: power(saved?.sphereHundredths),
        cylinder: power(saved?.cylinderHundredths),
        axis: saved?.axis == null ? '' : String(saved.axis),
        add: power(saved?.addHundredths),
        distanceAcuity: saved?.distanceAcuity ?? '',
        nearAcuity: saved?.nearAcuity ?? '',
    };
}

export function hasMeasurement(reading: DraftReading) {
    return measurementFields.some(({ name }) => reading[name].trim() !== '');
}

function power(value?: number | null) {
    if (value == null) return '';
    return `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}
