import type { FC, SVGProps } from 'react';
import {
  BedDouble,
  BarChart3,
  CalendarClock,
  DollarSign,
  Home,
  MailOpen,
  Microscope,
  PillBottle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';

export type NavIcon = FC<SVGProps<SVGSVGElement>>;

export interface NavLink {
  href: string;
  label: string;
  icon?: NavIcon;
}

export const NAV_BY_ROLE: Record<string, { label: string; groups: { label?: string; items: NavLink[] }[] }> = {
  SUPER_ADMIN: {
    label: 'Platform Overview',
    groups: [
      { label: 'Overview', items: [{ href: '/dashboard', label: 'Platform Dashboard', icon: Home }] },
      { label: 'Hospitals', items: [{ href: '/hospitals', label: 'Hospitals', icon: Stethoscope }, { href: '/departments', label: 'Departments', icon: BedDouble }, { href: '/users', label: 'Users', icon: Users }] },
      { label: 'Workflow', items: [{ href: '/patients', label: 'Patients', icon: Users }, { href: '/doctors', label: 'Doctors', icon: ShieldCheck }, { href: '/appointments', label: 'Appointments', icon: CalendarClock }, { href: '/medical-records', label: 'Medical Records', icon: Stethoscope }] },
      { label: 'Clinical', items: [{ href: '/prescriptions', label: 'Prescriptions', icon: Stethoscope }, { href: '/laboratory', label: 'Laboratory', icon: Microscope }] },
      { label: 'Pharmacy', items: [{ href: '/pharmacy', label: 'Pharmacy', icon: PillBottle }] },
      { label: 'Finance', items: [{ href: '/billing', label: 'Billing', icon: DollarSign }, { href: '/payments', label: 'Payments', icon: ShieldAlert }, { href: '/reports', label: 'Reports', icon: BarChart3 }] },
      { label: 'Operations', items: [{ href: '/notifications', label: 'Notifications', icon: MailOpen }, { href: '/settings', label: 'Settings', icon: Settings }] },
    ],
  },
  HOSPITAL_ADMIN: {
    label: 'Hospital Dashboard',
    groups: [
      { label: 'Overview', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }] },
      { label: 'Facility', items: [{ href: '/departments', label: 'Departments & Rooms', icon: BedDouble }, { href: '/users', label: 'Staff & Users', icon: Users }] },
      { label: 'Workflow', items: [{ href: '/patients', label: 'Patients', icon: Users }, { href: '/doctors', label: 'Doctors', icon: ShieldCheck }, { href: '/appointments', label: 'Appointments', icon: CalendarClock }, { href: '/medical-records', label: 'Medical Records', icon: Stethoscope }] },
      { label: 'Clinical', items: [{ href: '/prescriptions', label: 'Prescriptions', icon: Stethoscope }, { href: '/laboratory', label: 'Laboratory', icon: Microscope }, { href: '/pharmacy', label: 'Pharmacy', icon: PillBottle }] },
      { label: 'Finance', items: [{ href: '/billing', label: 'Billing', icon: DollarSign }, { href: '/payments', label: 'Payments', icon: ShieldAlert }, { href: '/reports', label: 'Reports', icon: BarChart3 }] },
      { label: 'Operations', items: [{ href: '/notifications', label: 'Notifications', icon: MailOpen }, { href: '/settings', label: 'Settings', icon: Settings }] },
    ],
  },
  DOCTOR: {
    label: 'Doctor Dashboard',
    groups: [
      { label: 'Clinical', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }, { href: '/patients', label: 'Patients', icon: Users }, { href: '/appointments', label: 'Appointments', icon: CalendarClock }] },
      { label: 'Medical', items: [{ href: '/medical-records', label: 'Medical Records', icon: Stethoscope }, { href: '/prescriptions', label: 'Prescriptions', icon: Stethoscope }, { href: '/laboratory', label: 'Laboratory', icon: Microscope }] },
      { label: 'Ops', items: [{ href: '/profile', label: 'My Profile', icon: Users }] },
    ],
  },
  NURSE: {
    label: 'Nurse Dashboard',
    groups: [
      { label: 'WARD', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }, { href: '/patients', label: 'Patients', icon: Users }, { href: '/appointments', label: 'Appointments', icon: CalendarClock }, { href: '/medical-records', label: 'Vitals & Notes', icon: Stethoscope }] },
      { label: 'Ops', items: [{ href: '/profile', label: 'Profile', icon: Users }] },
    ],
  },
  RECEPTIONIST: {
    label: 'Receptionist Dashboard',
    groups: [
      { label: 'FRONT', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }, { href: '/patients', label: 'Patients', icon: Users }, { href: '/appointments', label: 'Appointments', icon: CalendarClock }] },
      { label: 'FINANCE', items: [{ href: '/billing', label: 'Invoices', icon: DollarSign }, { href: '/payments', label: 'Payments', icon: ShieldAlert }] },
      { label: 'Ops', items: [{ href: '/profile', label: 'Profile', icon: Users }] },
    ],
  },
  LAB_TECHNICIAN: {
    label: 'Lab Technician Dashboard',
    groups: [
      { label: 'LAB', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }, { href: '/laboratory', label: 'Orders & Reports', icon: Microscope }] },
      { label: 'Ops', items: [{ href: '/profile', label: 'Profile', icon: Users }] },
    ],
  },
  PHARMACIST: {
    label: 'Pharmacist Dashboard',
    groups: [
      { label: 'PHARMA', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }, { href: '/pharmacy', label: 'Inventory & Dispensing', icon: PillBottle }] },
      { label: 'Ops', items: [{ href: '/profile', label: 'Profile', icon: Users }] },
    ],
  },
  ACCOUNTANT: {
    label: 'Accountant Dashboard',
    groups: [
      { label: 'FINANCE', items: [{ href: '/dashboard', label: 'Dashboard', icon: Home }, { href: '/billing', label: 'Invoices', icon: DollarSign }, { href: '/payments', label: 'Payments', icon: ShieldAlert }, { href: '/reports', label: 'Reports', icon: BarChart3 }] },
      { label: 'Ops', items: [{ href: '/profile', label: 'Profile', icon: Users }] },
    ],
  },
  PATIENT: {
    label: 'Patient Dashboard',
    groups: [
      { label: 'PATIENT', items: [
        { href: '/dashboard', label: 'My Dashboard', icon: Home },
        { href: '/medical-records', label: 'Medical Records', icon: Stethoscope },
        { href: '/prescriptions', label: 'Prescriptions', icon: PillBottle },
        { href: '/appointments', label: 'Appointments', icon: CalendarClock },
        { href: '/billing', label: 'Invoices', icon: DollarSign },
        { href: '/payments', label: 'Payment History', icon: ShieldAlert },
        { href: '/profile', label: 'My Profile', icon: Users },
      ] },
    ],
  },
};
