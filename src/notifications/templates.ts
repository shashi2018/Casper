/**
 * Casper Notification System - Templates
 * 
 * Notification templates for common notification types.
 * 
 * @module @casper/notifications/templates
 */

import { NotificationTemplate, NotificationType, NotificationChannel } from './types';

/**
 * Built-in notification templates
 */
export const BUILTIN_TEMPLATES: NotificationTemplate[] = [
  // Alert templates
  {
    id: 'alert-health',
    name: 'Health Alert',
    type: NotificationType.ALERT,
    title: 'Health Alert: {{title}}',
    body: 'Your health metric {{metric}} has {{direction}} to {{value}}. {{action}}',
    variables: ['title', 'metric', 'direction', 'value', 'action'],
    supportedChannels: [NotificationChannel.TELEGRAM, NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'alert-financial',
    name: 'Financial Alert',
    type: NotificationType.ALERT,
    title: 'Financial Alert: {{title}}',
    body: 'Your financial metric {{metric}} has {{direction}} to {{value}}. {{action}}',
    variables: ['title', 'metric', 'direction', 'value', 'action'],
    supportedChannels: [NotificationChannel.TELEGRAM, NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'alert-system',
    name: 'System Alert',
    type: NotificationType.ALERT,
    title: 'System Alert: {{title}}',
    body: 'System component {{component}} is {{status}}. {{details}}',
    variables: ['title', 'component', 'status', 'details'],
    supportedChannels: [NotificationChannel.TELEGRAM, NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  // Reminder templates
  {
    id: 'reminder-meeting',
    name: 'Meeting Reminder',
    type: NotificationType.REMINDER,
    title: 'Meeting Reminder: {{meetingName}}',
    body: 'You have a meeting "{{meetingName}}" at {{time}}. {{location}}',
    variables: ['meetingName', 'time', 'location'],
    supportedChannels: [NotificationChannel.TELEGRAM, NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'reminder-bill',
    name: 'Bill Payment Reminder',
    type: NotificationType.REMINDER,
    title: 'Bill Due: {{billName}}',
    body: 'Your bill "{{billName}}" of {{amount}} is due on {{dueDate}}.',
    variables: ['billName', 'amount', 'dueDate'],
    supportedChannels: [NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  // Report templates
  {
    id: 'report-ready',
    name: 'Report Ready',
    type: NotificationType.REPORT_READY,
    title: 'Report Ready: {{reportName}}',
    body: 'Your report "{{reportName}}" for {{period}} is ready. {{downloadUrl}}',
    variables: ['reportName', 'period', 'downloadUrl'],
    supportedChannels: [NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  // Update templates
  {
    id: 'update-travel',
    name: 'Travel Update',
    type: NotificationType.UPDATE,
    title: 'Travel Update: {{destination}}',
    body: 'Your trip to {{destination}} has been {{status}}. {{details}}',
    variables: ['destination', 'status', 'details'],
    supportedChannels: [NotificationChannel.TELEGRAM, NotificationChannel.EMAIL, NotificationChannel.PUSH],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'update-news',
    name: 'News Update',
    type: NotificationType.UPDATE,
    title: 'News: {{headline}}',
    body: '{{summary}}\n\n{{url}}',
    variables: ['headline', 'summary', 'url'],
    supportedChannels: [NotificationChannel.TELEGRAM, NotificationChannel.EMAIL],
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

/**
 * Render a template with variables
 * 
 * @param template - Notification template
 * @param variables - Variable values
 * @returns Rendered title and body
 */
export function renderTemplate(
  template: NotificationTemplate,
  variables: Record<string, string>
): { title: string; body: string } {
  let title = template.title;
  let body = template.body;

  for (const [key, value] of Object.entries(variables)) {
    const placeholder = `{{${key}}}`;
    title = title.replace(new RegExp(placeholder, 'g'), value);
    body = body.replace(new RegExp(placeholder, 'g'), value);
  }

  return { title, body };
}

/**
 * Get a template by ID
 * 
 * @param templateId - Template ID
 * @returns Template or undefined
 */
export function getTemplate(templateId: string): NotificationTemplate | undefined {
  return BUILTIN_TEMPLATES.find(t => t.id === templateId);
}

/**
 * Get all templates
 */
export function getAllTemplates(): NotificationTemplate[] {
  return [...BUILTIN_TEMPLATES];
}

/**
 * Get templates by type
 * 
 * @param type - Notification type
 */
export function getTemplatesByType(type: NotificationType): NotificationTemplate[] {
  return BUILTIN_TEMPLATES.filter(t => t.type === type);
}
