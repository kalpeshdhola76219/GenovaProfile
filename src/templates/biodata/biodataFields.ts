import React from 'react';
import { DocumentData } from '../../types/document';
import { sanitizeDocumentTextFields, sanitizeText } from '../../utils/textSanitizer';

export { sanitizeDocumentTextFields, sanitizeText };

export const BIODATA_HEADER_ROW_STYLE: React.CSSProperties = {
  display: 'table',
  width: '100%',
  borderCollapse: 'collapse',
};

export const BIODATA_HEADER_LEFT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'left',
  paddingRight: '16px',
};

export const BIODATA_HEADER_RIGHT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'right',
};

export const BIODATA_ROW_STYLE: React.CSSProperties = {
  display: 'table',
  width: '100%',
  tableLayout: 'fixed',
  borderCollapse: 'collapse',
};

export const BIODATA_LEFT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'left',
  paddingRight: '12px',
};

export const BIODATA_RIGHT_STYLE: React.CSSProperties = {
  display: 'table-cell',
  verticalAlign: 'top',
  textAlign: 'right',
};

/**
 * Maximum character limits for matrimonial biodata fields to prevent layout overflows
 * while ensuring comprehensive profile presentation.
 */
export const MAX_ADDITIONAL_FAMILY_MEMBERS = 4;
export const MAX_ADDITIONAL_PHOTOS = 3;

export const BIODATA_LIMITS = {
  'personal.fullName': 40,
  'personal.height': 15,
  'personal.weight': 15,
  'personal.bloodGroup': 15,
  'personal.complexion': 15,
  'personal.motherTongue': 25,
  'personal.religion': 25,
  'personal.caste': 25,
  'personal.subCaste': 25,
  'personal.gotra': 25,
  'personal.rashi': 25,
  'personal.nakshatra': 25,
  'personal.placeOfBirth': 30,
  'personal.workLocation': 30,
  'personal.professionalTitle': 50,
  'personal.companyName': 40,
  'personal.annualIncome': 20,
  'education.degree': 40,
  'education.institute': 50,
  'education.endYear': 9,
  'family.fatherName': 35,
  'family.motherName': 35,
  'family.fatherOccupation': 40,
  'family.motherOccupation': 40,
  'family.brothersCount': 3,
  'family.sistersCount': 3,
  'family.marriedBrothers': 30,
  'family.marriedSisters': 30,
  'family.familyType': 40,
  'family.nativePlace': 30,
  'family.additionalMembers.relation': 15,
  'family.additionalMembers.name': 15,
  'marriage.hobbies': 80,
  'marriage.aboutMe': 300,
  'marriage.partnerExpectations': 250,
  'contact.phone': 15,
  'contact.email': 50,
  'contact.address': 100,
  'contact.city': 25,
  'contact.state': 25,
  'contact.country': 25,
} as const;

export type BiodataLimitKey = keyof typeof BIODATA_LIMITS;

/**
 * Counts Unicode code points (handles Devanagari/Gujarati letters accurately).
 */
export function countChars(value?: string | null): number {
  if (!value) return 0;
  return Array.from(value).length;
}

/**
 * Slices a value to the character limit for a given biodata path.
 */
export function sliceBiodataField(value: string, key: BiodataLimitKey): string {
  const limit = BIODATA_LIMITS[key];
  return Array.from(value).slice(0, limit).join('');
}

/**
 * Render-time truncation for legacy saved documents exceeding BIODATA_LIMITS.
 * Returns the original string unchanged when within the limit; appends "…" when cut.
 */
export function truncateBiodataText(value: string | undefined | null, key: BiodataLimitKey): string {
  if (!value) return '';
  const limit = BIODATA_LIMITS[key];
  const chars = Array.from(value);
  if (chars.length <= limit) return value;
  return `${chars.slice(0, Math.max(1, limit - 1)).join('').trimEnd()}…`;
}

/**
 * Returns a render-safe copy of a biodata document with over-limit fields
 * truncated using "…" without mutating stored user data.
 */
export function applyBiodataLimitsForRender(rawData: DocumentData): DocumentData {
  if (!rawData || rawData.type !== 'biodata') return rawData;
  const p = rawData.personal || ({} as DocumentData['personal']);
  const f = rawData.family || ({} as DocumentData['family']);
  const m = rawData.marriage || ({} as DocumentData['marriage']);
  const c = rawData.contact || ({} as DocumentData['contact']);

  const cut = (val: string | undefined, key: BiodataLimitKey): string | undefined =>
    typeof val === 'string' ? truncateBiodataText(val, key) : val;

  return {
    ...rawData,
    personal: {
      ...p,
      fullName: cut(p.fullName, 'personal.fullName') ?? '',
      height: cut(p.height, 'personal.height'),
      weight: cut(p.weight, 'personal.weight'),
      bloodGroup: cut(p.bloodGroup, 'personal.bloodGroup'),
      complexion: cut(p.complexion, 'personal.complexion'),
      motherTongue: cut(p.motherTongue, 'personal.motherTongue'),
      religion: cut(p.religion, 'personal.religion'),
      caste: cut(p.caste, 'personal.caste'),
      subCaste: cut(p.subCaste, 'personal.subCaste'),
      gotra: cut(p.gotra, 'personal.gotra'),
      rashi: cut(p.rashi, 'personal.rashi'),
      nakshatra: cut(p.nakshatra, 'personal.nakshatra'),
      placeOfBirth: cut(p.placeOfBirth, 'personal.placeOfBirth'),
      workLocation: cut(p.workLocation, 'personal.workLocation'),
      professionalTitle: cut(p.professionalTitle, 'personal.professionalTitle'),
      occupation: cut(p.occupation, 'personal.professionalTitle'),
      companyName: cut(p.companyName, 'personal.companyName'),
      annualIncome: cut(p.annualIncome, 'personal.annualIncome'),
    },
    education: Array.isArray(rawData.education)
      ? rawData.education.map((edu) =>
          edu
            ? {
                ...edu,
                degree: cut(edu.degree, 'education.degree') ?? '',
                institute: cut(edu.institute, 'education.institute') ?? '',
                endYear: cut(edu.endYear, 'education.endYear'),
              }
            : edu
        )
      : rawData.education,
    family: {
      ...f,
      fatherName: cut(f.fatherName, 'family.fatherName'),
      motherName: cut(f.motherName, 'family.motherName'),
      fatherOccupation: cut(f.fatherOccupation, 'family.fatherOccupation'),
      motherOccupation: cut(f.motherOccupation, 'family.motherOccupation'),
      brothersCount: cut(f.brothersCount, 'family.brothersCount'),
      sistersCount: cut(f.sistersCount, 'family.sistersCount'),
      marriedBrothers: cut(f.marriedBrothers, 'family.marriedBrothers'),
      marriedSisters: cut(f.marriedSisters, 'family.marriedSisters'),
      familyType: cut(f.familyType, 'family.familyType'),
      nativePlace: cut(f.nativePlace, 'family.nativePlace'),
      familyAddress: cut(f.familyAddress, 'contact.address'),
      additionalMembers: Array.isArray(f.additionalMembers)
        ? f.additionalMembers.map((member) =>
            member
              ? {
                  ...member,
                  relation: cut(member.relation, 'family.additionalMembers.relation') ?? '',
                  name: cut(member.name, 'family.additionalMembers.name') ?? '',
                }
              : member
          )
        : f.additionalMembers,
    },
    marriage: {
      ...m,
      hobbies: cut(m.hobbies, 'marriage.hobbies'),
      aboutMe: cut(m.aboutMe, 'marriage.aboutMe'),
      partnerExpectations: cut(m.partnerExpectations, 'marriage.partnerExpectations'),
    },
    contact: {
      ...c,
      phone: cut(c.phone, 'contact.phone') ?? '',
      email: cut(c.email, 'contact.email') ?? '',
      address: cut(c.address, 'contact.address'),
      city: cut(c.city, 'contact.city'),
      state: cut(c.state, 'contact.state'),
      country: cut(c.country, 'contact.country'),
    },
    summary: typeof rawData.summary === 'string' ? truncateBiodataText(rawData.summary, 'marriage.aboutMe') : rawData.summary,
  };
}

/**
 * Helper to retrieve character limit for a given biodata field path.
 */
export function getBiodataFieldLimit(fieldKey: BiodataLimitKey): number {
  return BIODATA_LIMITS[fieldKey];
}

export interface BiodataFieldItem {
  key: string;
  label: string;
  value: string;
}

export interface BiodataSections {
  personal: BiodataFieldItem[];
  astrology: BiodataFieldItem[];
  family: BiodataFieldItem[];
  careerEducation: BiodataFieldItem[];
  aboutAndInterests: BiodataFieldItem[];
  expectations: BiodataFieldItem[];
  contact: BiodataFieldItem[];
}

/**
 * Calculates age in years from a date of birth string.
 * Supports ISO (YYYY-MM-DD), slash-delimited, and standard date formats.
 */
export function calculateAge(dob?: string): string {
  if (!dob || !dob.trim()) return '';
  const trimmed = dob.trim();

  let birthDate: Date | null = null;

  // Check for ISO format (YYYY-MM-DD or YYYY/MM/DD)
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    birthDate = new Date(year, month, day);
  } else {
    // Check for DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[1], 10);
      const month = parseInt(dmyMatch[2], 10) - 1;
      const year = parseInt(dmyMatch[3], 10);
      birthDate = new Date(year, month, day);
    } else {
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        birthDate = parsed;
      }
    }
  }

  if (!birthDate || isNaN(birthDate.getTime())) return '';

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  if (age >= 0 && age <= 130) {
    return String(age);
  }
  return '';
}

/**
 * Adds a key-value item to a list only if the value is non-empty and contains non-whitespace text.
 */
function addField(
  list: BiodataFieldItem[],
  key: string,
  label: string,
  value?: string | number | null
): void {
  if (value === undefined || value === null) return;
  const strVal = sanitizeText(String(value).trim());
  if (!strVal) return;
  list.push({ key, label, value: strVal });
}

/**
 * Groups and returns filled biodata details into structured sections.
 * Automatically computes age from date of birth when age is empty.
 * Skips empty fields and formats multi-item fields cleanly.
 */
export function getBiodataSections(rawData: DocumentData): BiodataSections {
  const data = applyBiodataLimitsForRender(sanitizeDocumentTextFields(rawData));
  const personalData = data?.personal || ({} as DocumentData['personal']);
  const familyData = data?.family || ({} as DocumentData['family']);
  const marriageData = data?.marriage || ({} as DocumentData['marriage']);
  const contactData = data?.contact || ({} as DocumentData['contact']);
  const educationList = Array.isArray(data?.education) ? data.education : [];
  const experienceList = Array.isArray(data?.experience) ? data.experience : [];

  // Determine age: calculate automatically if empty or whitespace
  let resolvedAge = (personalData.age || '').trim();
  if (!resolvedAge && personalData.dateOfBirth) {
    resolvedAge = calculateAge(personalData.dateOfBirth);
  }

  // 1. Personal Details
  const personal: BiodataFieldItem[] = [];
  addField(personal, 'fullName', 'Full Name', personalData.fullName);
  addField(personal, 'gender', 'Gender', personalData.gender);
  addField(personal, 'dateOfBirth', 'Date of Birth', personalData.dateOfBirth);
  addField(personal, 'age', 'Age', resolvedAge);
  addField(personal, 'height', 'Height', personalData.height);
  addField(personal, 'weight', 'Weight', personalData.weight);
  addField(personal, 'bloodGroup', 'Blood Group', personalData.bloodGroup);
  addField(personal, 'complexion', 'Complexion', personalData.complexion);
  addField(personal, 'maritalStatus', 'Marital Status', personalData.maritalStatus);
  addField(personal, 'diet', 'Diet', personalData.diet);
  addField(personal, 'religion', 'Religion', personalData.religion);
  addField(personal, 'caste', 'Caste', personalData.caste);
  addField(personal, 'subCaste', 'Sub-Caste', personalData.subCaste);
  addField(personal, 'motherTongue', 'Mother Tongue', personalData.motherTongue);

  // 2. Astrology / Kundali Details
  const astrology: BiodataFieldItem[] = [];
  addField(astrology, 'timeOfBirth', 'Time of Birth', personalData.timeOfBirth);
  addField(astrology, 'placeOfBirth', 'Place of Birth', personalData.placeOfBirth);
  addField(astrology, 'rashi', 'Rashi / Moon Sign', personalData.rashi);
  addField(astrology, 'nakshatra', 'Nakshatra', personalData.nakshatra);
  addField(astrology, 'gotra', 'Gotra', personalData.gotra);
  addField(astrology, 'manglik', 'Manglik Status', personalData.manglik);

  // 3. Family Details
  const family: BiodataFieldItem[] = [];
  addField(family, 'fatherName', "Father's Name", familyData.fatherName);
  addField(family, 'fatherOccupation', "Father's Occupation", familyData.fatherOccupation);
  addField(family, 'motherName', "Mother's Name", familyData.motherName);
  addField(family, 'motherOccupation', "Mother's Occupation", familyData.motherOccupation);
  addField(family, 'familyType', 'Family Type', familyData.familyType);
  addField(family, 'familyStatus', 'Family Status', familyData.familyStatus);
  addField(family, 'brothersCount', 'Brothers', familyData.brothersCount);
  addField(family, 'marriedBrothers', 'Married Brothers', familyData.marriedBrothers);
  addField(family, 'sistersCount', 'Sisters', familyData.sistersCount);
  addField(family, 'marriedSisters', 'Married Sisters', familyData.marriedSisters);
  addField(family, 'nativePlace', 'Native Place', familyData.nativePlace);
  addField(family, 'familyAddress', 'Family Address', familyData.familyAddress);

  // Additional Family Members / Custom Family Detail (up to MAX_ADDITIONAL_FAMILY_MEMBERS = 4)
  // Always appended LAST in the Family section.
  // Printed as soon as relation (custom name / label) is non-empty; answer (name) may be empty ('').
  if (Array.isArray(familyData.additionalMembers)) {
    familyData.additionalMembers.slice(0, MAX_ADDITIONAL_FAMILY_MEMBERS).forEach((member, idx) => {
      if (!member) return;
      const relation = sanitizeText((member.relation || '').trim());
      if (!relation) return;

      const name = sanitizeText((member.name || '').trim());
      const occ = sanitizeText((member.occupation || '').trim());
      const value = name ? (occ ? `${name} (${occ})` : name) : '';

      family.push({
        key: `additionalMember_${idx + 1}`,
        label: relation,
        value,
      });
    });
  }

  // 4. Career & Education Details
  const careerEducation: BiodataFieldItem[] = [];

  // Pre-build valid education entries so single vs numbered labels are accurate
  const validEducation = educationList
    .map((edu) => {
      if (!edu) return null;
      const degree = (edu.degree || '').trim();
      const institute = (edu.institute || '').trim();
      const endYear = (edu.endYear || '').trim();
      const score = (edu.score || '').trim();
      const degreeAndInstitute = [degree, institute].filter(Boolean).join(' — ');
      const combined = [
        degreeAndInstitute,
        endYear ? `(${endYear})` : '',
        score ? `[${score}]` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return combined ? { value: combined } : null;
    })
    .filter((item): item is { value: string } => item !== null);

  // Pre-build valid experience entries so single vs numbered labels and title dedup are accurate
  const validExperience = experienceList
    .map((exp) => {
      if (!exp) return null;
      const jobTitle = (exp.jobTitle || '').trim();
      const company = (exp.company || '').trim();
      const location = (exp.location || '').trim();
      const achievements = (exp.achievements || '').trim();
      const rolePart = [
        jobTitle,
        company ? `at ${company}` : '',
        location ? `(${location})` : '',
      ]
        .filter(Boolean)
        .join(' ');
      const combined = [rolePart, achievements].filter(Boolean).join(' — ');
      return combined ? { jobTitle, value: combined } : null;
    })
    .filter((item): item is { jobTitle: string; value: string } => item !== null);

  const trimmedProfessionalTitle = (personalData.professionalTitle || '').trim();
  const trimmedOccupation = (personalData.occupation || '').trim();
  const firstExperienceTitle = validExperience[0]?.jobTitle || '';
  const isDuplicateProfessionalTitle =
    trimmedProfessionalTitle !== '' &&
    firstExperienceTitle !== '' &&
    trimmedProfessionalTitle.toLowerCase() === firstExperienceTitle.toLowerCase();

  if (!isDuplicateProfessionalTitle) {
    addField(careerEducation, 'professionalTitle', 'Occupation', personalData.professionalTitle);
  }
  if (
    trimmedOccupation &&
    (isDuplicateProfessionalTitle ||
      trimmedOccupation.toLowerCase() !== trimmedProfessionalTitle.toLowerCase())
  ) {
    addField(careerEducation, 'occupation', 'Occupation', personalData.occupation);
  }
  addField(careerEducation, 'companyName', 'Company / Organization', personalData.companyName);
  addField(careerEducation, 'workLocation', 'Work Location', personalData.workLocation);
  addField(careerEducation, 'annualIncome', 'Annual Income', personalData.annualIncome);
  addField(careerEducation, 'education', 'Highest Qualification', personalData.education);

  // Array-based education items (if present)
  validEducation.forEach((edu, idx) => {
    const label = validEducation.length === 1 ? 'Education' : `Education ${idx + 1}`;
    addField(careerEducation, `educationItem_${idx + 1}`, label, edu.value);
  });

  // Array-based experience items (if present)
  validExperience.forEach((exp, idx) => {
    const label = validExperience.length === 1 ? 'Experience' : `Experience ${idx + 1}`;
    addField(careerEducation, `experienceItem_${idx + 1}`, label, exp.value);
  });

  // 5. About & Interests
  const aboutAndInterests: BiodataFieldItem[] = [];
  const aboutText = (marriageData.aboutMe || '').trim() || (data?.summary || '').trim();
  addField(aboutAndInterests, 'aboutMe', 'About Me', aboutText);
  addField(aboutAndInterests, 'hobbies', 'Hobbies', marriageData.hobbies);
  addField(aboutAndInterests, 'interests', 'Interests', marriageData.interests);
  addField(aboutAndInterests, 'lifestyle', 'Lifestyle', marriageData.lifestyle);

  // 6. Partner Expectations
  const expectations: BiodataFieldItem[] = [];
  addField(expectations, 'partnerExpectations', 'Partner Expectations', marriageData.partnerExpectations);

  // 7. Contact Details
  const contact: BiodataFieldItem[] = [];
  addField(contact, 'phone', 'Phone', contactData.phone);
  addField(contact, 'email', 'Email', contactData.email);
  addField(contact, 'address', 'Address', contactData.address);
  addField(contact, 'city', 'City', contactData.city);
  addField(contact, 'state', 'State', contactData.state);
  addField(contact, 'country', 'Country', contactData.country);
  addField(contact, 'linkedin', 'LinkedIn', contactData.linkedin);
  addField(contact, 'github', 'GitHub', contactData.github);
  addField(contact, 'portfolio', 'Portfolio', contactData.portfolio);
  addField(contact, 'website', 'Website', contactData.website);

  return {
    personal,
    astrology,
    family,
    careerEducation,
    aboutAndInterests,
    expectations,
    contact,
  };
}
