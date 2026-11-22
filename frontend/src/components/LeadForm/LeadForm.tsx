import { useState, type FormEvent, type ChangeEvent } from 'react';
import { submitLead } from '../../api/leads';
import './LeadForm.css';

const LeadForm = ({ project }: { project: string }) => {
  const [formData, setFormData] = useState({ name: '', phone: '' });
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [fieldErrors, setFieldErrors] = useState<{name?: string, phone?: string}>({});

  const handleNameChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData({ ...formData, name: value });

    // Реалтайм-проверка имени
    if (value.length > 0 && value.trim().length < 2) {
      setFieldErrors(prev => ({ ...prev, name: 'Имя должно содержать не менее 2 символов' }));
    } else {
      setFieldErrors(prev => ({ ...prev, name: undefined }));
    }
  };

  const handlePhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    // Оставляем только цифры, максимум 10 (т.к. +7 уже стоит в верстке)
    const inputDigits = e.target.value.replace(/\D/g, '').substring(0, 10); 

    if (!inputDigits) {
      setFormData({ ...formData, phone: '' });
      setFieldErrors(prev => ({ ...prev, phone: undefined }));
      return;
    }

    let formattedPhone = '';
    if (inputDigits.length > 0) formattedPhone += '(' + inputDigits.substring(0, 3);
    if (inputDigits.length >= 4) formattedPhone += ') ' + inputDigits.substring(3, 6);
    if (inputDigits.length >= 7) formattedPhone += '-' + inputDigits.substring(6, 8);
    if (inputDigits.length >= 9) formattedPhone += '-' + inputDigits.substring(8, 10);

    setFormData({ ...formData, phone: formattedPhone });
    setFieldErrors(prev => ({ ...prev, phone: undefined }));
  };

  const validateForm = () => {
    const errors: {name?: string, phone?: string} = {};
    let isValid = true;

    if (formData.name.trim().length < 2) {
      errors.name = 'Имя должно содержать не менее 2 символов';
      isValid = false;
    }
    
    // Проверяем, что введено 10 цифр (без учета +7)
    if (formData.phone.replace(/\D/g, '').length < 10) {
      errors.phone = 'Введите корректный номер телефона';
      isValid = false;
    }

    setFieldErrors(errors);
    return isValid;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;

    setStatus('loading');
    
    // Жестко приклеиваем +7 к очищенным цифрам перед отправкой
    const cleanPhone = '+7' + formData.phone.replace(/\D/g, '');

    try {
      await submitLead({
        name: formData.name,
        phone: cleanPhone,
        project,
      });
      setStatus('success');
      setFormData({ name: '', phone: '' });
      setFieldErrors({});
    } catch (err) {
      setStatus('error');
    }
  };

  return (
    <section id="lead-form" className="lead-section">
      <div className="lead-container">
        <div className="lead-content">
          <h2>ОБСУДИТЬ ПРОЕКТ</h2>
          <p>Оставьте свои контакты, и наш главный архитектор свяжется с вами для первичной консультации и расчета стоимости.</p>
        </div>

        <div className="lead-form-wrapper">
          {status === 'success' ? (
            <div className="success-message">
              <h3>ЗАЯВКА ПРИНЯТА</h3>
              <p>Мы свяжемся с вами в ближайшее время.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="premium-form" noValidate>
              
              <div className={`input-group ${fieldErrors.name ? 'has-error' : ''}`}>
                <input 
                  type="text" 
                  placeholder="Ваше имя" 
                  value={formData.name}
                  onChange={handleNameChange}
                  maxLength={20}
                />
                {fieldErrors.name && <span className="field-error-text">{fieldErrors.name}</span>}
              </div>

              <div className={`input-group ${fieldErrors.phone ? 'has-error' : ''}`}>
                <div className="phone-wrapper">
                  <span className="phone-prefix">+7</span>
                  <input 
                    type="tel" 
                    placeholder="(999) 000-00-00" 
                    value={formData.phone}
                    onChange={handlePhoneChange}
                  />
                </div>
                {fieldErrors.phone && <span className="field-error-text">{fieldErrors.phone}</span>}
              </div>

              <button 
                type="submit" 
                className="btn-submit" 
                disabled={status === 'loading'}
              >
                {status === 'loading' ? 'ОТПРАВКА...' : 'ПОЛУЧИТЬ РАСЧЕТ'}
              </button>
              
              {status === 'error' && (
                <span className="error-message" style={{ display: 'block', marginTop: '15px', color: '#ff5252', textAlign: 'center' }}>
                  Произошла ошибка соединения с сервером.
                </span>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

export default LeadForm;
