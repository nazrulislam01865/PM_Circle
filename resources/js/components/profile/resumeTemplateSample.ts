import type { ResumeDocument } from './resumeFieldSchema';

/** One short fictional entry per section, including custom-template sections. */
export const resumeTemplateSampleDocument: ResumeDocument = {
    headline: 'Project Coordinator', phone: '', portfolio: '', github: '', linkedin: '',
    education: [{ title: 'Example University', subtitle: 'BBA', period: '2018 – 2022', description: 'Studied business and project management.' }],
    experience: [{ title: 'Example Digital Services', subtitle: 'Project Coordinator', period: '2023 – Present', description: 'Coordinate delivery schedules and stakeholder updates.', technical: 'Jira, reporting', soft: 'Communication' }],
    projects: [{ title: 'Delivery dashboard', subtitle: 'Project Coordinator', description: 'Coordinated requirements and reporting.' }],
    skills: [{ title: 'Professional skills', description: 'Planning, Agile, reporting' }],
    leadership: [{ title: 'Delivery working group', subtitle: 'Coordinator', description: 'Facilitated team planning.' }],
    certifications: [{ title: 'Project management fundamentals' }],
    achievements: [{ title: 'Successful team delivery', period: '2024' }],
    research: [{ title: 'Delivery performance study', subtitle: 'Research contributor', description: 'Reviewed delivery metrics.' }],
    publications: [{ title: 'Project delivery practices', subtitle: 'Sample publication' }],
    competitions: [{ title: 'Project case study challenge', subtitle: 'Participant' }],
    languages: [{ title: 'English', description: 'Professional' }],
    interests: [{ title: 'Professional development' }],
    references: [{ title: 'Available on request' }],
    additional: [{ title: 'Volunteer experience', description: 'Supported community activities.' }],
};
