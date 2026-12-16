import type { ILead } from '../types';
import { getAttribution } from '../utils/utm';

export const submitLead = async (leadData: ILead & { consent: true }) => {
  try {
    const response = await fetch(`/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...getAttribution(), ...leadData }),
    });

    if (!response.ok) {
      throw new Error('Ошибка сервера при отправке заявки');
    }

    const data = await response.json();

    return data;
  } catch (error) {
    console.error('Ошибка при отправке лида:', error);
    throw error;
  }
};
