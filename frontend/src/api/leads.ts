import type { ILead } from '../types';


// Пока работаем локально, стучимся на порт 8080, где крутится твой Go-сервер
// const API_URL = 'http://localhost:8080/api';

export const submitLead = async (leadData: ILead) => {
  try {
    const response = await fetch(`/api/leads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(leadData),
    });

    if (!response.ok) {
      throw new Error('Ошибка сервера при отправке заявки');
    }

    // Твой Go-бэкенд возвращает JSON, мы его парсим
    return await response.json();
  } catch (error) {
    console.error('Ошибка при отправке лида:', error);
    throw error;
  }
};