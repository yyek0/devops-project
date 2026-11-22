import { useLayoutEffect, useRef, useState } from 'react';
import { projectsData } from '../../data/projectsData';
import './Projects.css';

type Project = (typeof projectsData)[number];

const Projects = ({ onRequestPrice }: { onRequestPrice: (project: string) => void }) => {
  const planDialog = useRef<HTMLDialogElement>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  useLayoutEffect(() => {
    if (selectedProject) planDialog.current?.showModal();
  }, [selectedProject]);

  return (
    <section id="projects" className="projects-section">
      <div className="projects-container">
        <h2 className="projects-heading">Выберите свой дом</h2>

        <div className="projects-grid">
          {projectsData.map((project) => (
            <article className="project-card" key={project.id}>
              <div className="project-facade">
                <img
                  src={`/images/projects/house-${project.id}.jpg`}
                  alt={`Фасад дома площадью ${project.area} м²`}
                  loading="lazy"
                />
              </div>
              <div className="project-card-content">
                <h3>Проект дома, {project.area} м²</h3>
                <p>{project.features}</p>
                <div className="project-actions">
                  <button type="button" aria-haspopup="dialog" onClick={() => setSelectedProject(project)}>
                    Смотреть планировку
                  </button>
                  <a href="#lead-form" onClick={() => onRequestPrice(`Проект ${project.id}, ${project.area} м²`)}>
                    Узнать стоимость
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <dialog
        className="project-plan"
        ref={planDialog}
        aria-labelledby="project-plan-title"
        onClose={() => setSelectedProject(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="project-plan-content">
          <div className="project-plan-header">
            <h3 id="project-plan-title">
              {selectedProject ? `Планировка дома, ${selectedProject.area} м²` : 'Планировка дома'}
            </h3>
            <button type="button" aria-label="Закрыть планировку" onClick={() => planDialog.current?.close()}>
              ×
            </button>
          </div>
          {selectedProject && (
            <img
              src={`/images/projects/house-${selectedProject.id}-plan.jpg`}
              alt={`Планировка дома площадью ${selectedProject.area} м²`}
              loading="lazy"
            />
          )}
        </div>
      </dialog>
    </section>
  );
};

export default Projects;
