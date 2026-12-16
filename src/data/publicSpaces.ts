import type { AcademicResource, InvestmentAxis, Store } from '../types/publicSpaces'

export const fallbackStores: Store[] = [
  {
    id: 'informatique-reseaux',
    title: 'Informatique & Réseaux',
    description: 'Postes de travail, stockage et équipements pour des réseaux fiables.',
    product_category: 'Informatique',
    sort_order: 1,
  },
  {
    id: 'electrotechnique-energie',
    title: 'Électrotechnique & Énergie',
    description: 'Protection, distribution et solutions pour vos installations électriques.',
    product_category: 'Électrotechnique',
    sort_order: 2,
  },
  {
    id: 'composants-outillage',
    title: 'Composants & Outillage',
    description: 'Instruments de mesure, composants électroniques et matériel d’atelier.',
    product_category: 'Électronique',
    sort_order: 3,
  },
]

export const fallbackAcademicResources: AcademicResource[] = [
  {
    id: 'fiches-techniques',
    title: 'Lire une fiche technique',
    summary: 'Repères pour comparer les caractéristiques d’un équipement et choisir selon son usage.',
    subject: 'Méthode',
    format: 'Guide pratique',
    level: 'Tous niveaux',
    duration: 'Lecture libre',
    sort_order: 1,
  },
  {
    id: 'fondamentaux-reseaux',
    title: 'Fondamentaux des réseaux',
    summary: 'Notions de base sur les équipements réseau, leurs rôles et leur mise en relation.',
    subject: 'Informatique',
    format: 'Parcours',
    level: 'Initiation',
    duration: 'À votre rythme',
    sort_order: 2,
  },
  {
    id: 'mesure-electrique',
    title: 'Mesure électrique en pratique',
    summary: 'Principes de mesure, choix des instruments et lecture des valeurs usuelles.',
    subject: 'Électrotechnique',
    format: 'Fiche technique',
    level: 'Intermédiaire',
    duration: 'Lecture libre',
    sort_order: 3,
  },
  {
    id: 'atelier-electronique',
    title: 'Repères pour l’atelier électronique',
    summary: 'Une introduction aux composants courants, à l’outillage et aux gestes de diagnostic.',
    subject: 'Électronique',
    format: 'Guide d’étude',
    level: 'Initiation',
    duration: 'À votre rythme',
    sort_order: 4,
  },
]

export const fallbackInvestmentAxes: InvestmentAxis[] = [
  {
    id: 'distribution-technique',
    title: 'Distribution spécialisée',
    description: 'Développer une offre technique accessible et un réseau de distribution de proximité.',
    signal: 'Dossier de développement',
    sort_order: 1,
  },
  {
    id: 'services-equipements',
    title: 'Services autour des équipements',
    description: 'Étudier des services d’accompagnement, de maintenance et de conseil technique.',
    signal: 'Partenariat opérationnel',
    sort_order: 2,
  },
  {
    id: 'transmission-competences',
    title: 'Transmission des compétences',
    description: 'Créer des passerelles entre les ressources pédagogiques et les besoins du terrain.',
    signal: 'Impact local',
    sort_order: 3,
  },
]
