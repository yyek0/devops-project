import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { projectsData } from '../../data/projectsData';
import './Projects.css';

type Project = (typeof projectsData)[number];

const projectCount = projectsData.length;
const middleSetStart = projectCount * 2;
const initialIndex = middleSetStart + 1;
const carouselProjects = Array.from({ length: 5 }, () => projectsData).flat();

const getCenterOffset = (slider: HTMLDivElement, slide: Element) => {
  const rect = slide.getBoundingClientRect();
  return rect.left + rect.width / 2 - slider.getBoundingClientRect().left - slider.clientWidth / 2;
};

const getCenterIndex = (slider: HTMLDivElement) => {
  const firstOffset = getCenterOffset(slider, slider.children[0]);
  const step = getCenterOffset(slider, slider.children[1]) - firstOffset;
  const index = Math.round(-firstOffset / step);
  return Math.max(0, Math.min(index, carouselProjects.length - 1));
};

const scrollToProject = (slider: HTMLDivElement, index: number, behavior: ScrollBehavior) => {
  const slide = slider.children[index];
  slider.scrollTo({ left: slider.scrollLeft + getCenterOffset(slider, slide), behavior });
};

const Projects = ({ onRequestPrice }: { onRequestPrice: (project: string) => void }) => {
  const sliderRef = useRef<HTMLDivElement>(null);
  const planDialog = useRef<HTMLDialogElement>(null);
  const targetIndex = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [loadPhotos, setLoadPhotos] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const moveProject = useCallback((slider: HTMLDivElement, direction: -1 | 1) => {
    const index = (targetIndex.current ?? getCenterIndex(slider)) + direction;
    // Keep neighbors visible even if held keys reach the outer set before scrolling settles.
    if (index < 2 || index >= carouselProjects.length - 2) return;

    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    targetIndex.current = index;
    scrollToProject(slider, index, behavior);
  }, []);

  useLayoutEffect(() => {
    const slider = sliderRef.current;
    if (slider) scrollToProject(slider, initialIndex, 'instant');
  }, []);

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    // Load the shared images as the carousel approaches the viewport so copies are ready.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;

      setLoadPhotos(true);
      observer.disconnect();
    }, { rootMargin: '300px' });
    observer.observe(slider);

    const hasScrollEnd = Reflect.has(slider, 'onscrollend');
    let settleTimer: number | undefined;
    let touching = false;
    let lastWheelTime = -Infinity;

    const settle = () => {
      targetIndex.current = null;
      const index = getCenterIndex(slider);
      const inOuterSet = index < projectCount || index >= carouselProjects.length - projectCount;
      if (inOuterSet) {
        // At rest, an identical sequence can take over without a visible change.
        const middleIndex = middleSetStart + index % projectCount;
        const focused = document.activeElement;
        if (focused !== slider && slider.contains(focused)) slider.focus({ preventScroll: true });
        scrollToProject(slider, middleIndex, 'instant');
        setActiveIndex(middleIndex);
      } else {
        setActiveIndex(index);
      }
    };

    const scheduleSettle = () => {
      window.clearTimeout(settleTimer);
      if (!touching) settleTimer = window.setTimeout(settle, 180);
    };

    const startTouch = () => {
      touching = true;
      targetIndex.current = null;
      window.clearTimeout(settleTimer);
    };

    const endTouch = (event: TouchEvent) => {
      touching = event.touches.length > 0;
      if (!hasScrollEnd) scheduleSettle();
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      if (event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
        targetIndex.current = null;
        return;
      }
      if (!event.cancelable) return;

      event.preventDefault();
      const now = performance.now();
      if (now - lastWheelTime >= 180) {
        moveProject(slider, event.deltaY > 0 ? 1 : -1);
        lastWheelTime = now;
      }
    };

    if (hasScrollEnd) slider.addEventListener('scrollend', settle);
    else slider.addEventListener('scroll', scheduleSettle);

    slider.addEventListener('touchstart', startTouch, { passive: true });
    slider.addEventListener('touchend', endTouch, { passive: true });
    slider.addEventListener('touchcancel', endTouch, { passive: true });
    slider.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      observer.disconnect();
      window.clearTimeout(settleTimer);
      slider.removeEventListener('scrollend', settle);
      slider.removeEventListener('scroll', scheduleSettle);
      slider.removeEventListener('touchstart', startTouch);
      slider.removeEventListener('touchend', endTouch);
      slider.removeEventListener('touchcancel', endTouch);
      slider.removeEventListener('wheel', handleWheel);
    };
  }, [moveProject]);

  useLayoutEffect(() => {
    if (selectedProject) planDialog.current?.showModal();
  }, [selectedProject]);

  return (
    <section id="projects" className="projects-section">
      <div className="projects-container">
        <h2 className="projects-heading">Выберите свой дом</h2>

        <div
          className="projects-slider"
          onKeyDown={(event) => {
            const slider = sliderRef.current;
            if (!slider || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;

            event.preventDefault();
            if (slider.contains(event.target as Node)) slider.focus({ preventScroll: true });
            moveProject(slider, event.key === 'ArrowRight' ? 1 : -1);
          }}
        >
          {([-1, 1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              className={`projects-arrow ${direction === -1 ? 'projects-arrow-left' : 'projects-arrow-right'}`}
              aria-label={direction === -1 ? 'Предыдущий проект' : 'Следующий проект'}
              onClick={() => {
                if (sliderRef.current) moveProject(sliderRef.current, direction);
              }}
            >
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d={direction === -1 ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
              </svg>
            </button>
          ))}
          <div
            className="projects-scroll-wrapper"
            ref={sliderRef}
            tabIndex={0}
            role="region"
            aria-label="Проекты"
            onScroll={(event) => setActiveIndex(getCenterIndex(event.currentTarget))}
          >
            {carouselProjects.map((project, index) => (
              <div
                className="project-slide"
                key={`${Math.floor(index / projectCount)}-${project.id}`}
                inert={index < activeIndex - 3 || index > activeIndex + projectCount - 4}
              >
                <article className={`project-card${index % projectCount === activeIndex % projectCount ? ' project-card-active' : ''}`}>
                  <div className="project-facade">
                    <img
                      src={`/images/projects/house-${project.id}.jpg`}
                      alt={`Фасад дома площадью ${project.area} м²`}
                      loading={loadPhotos ? 'eager' : 'lazy'}
                    />
                  </div>
                  <div className="project-card-content">
                    <h3>Проект дома, {project.area} м²</h3>
                    <p>{project.features}</p>
                    <div className="project-actions">
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        tabIndex={index === activeIndex ? undefined : -1}
                        onClick={() => setSelectedProject(project)}
                      >
                        Смотреть планировку
                      </button>
                      <a
                        href="#lead-form"
                        tabIndex={index === activeIndex ? undefined : -1}
                        onClick={() => onRequestPrice(`Проект ${project.id}, ${project.area} м²`)}
                      >
                        Узнать стоимость
                      </a>
                    </div>
                  </div>
                </article>
              </div>
            ))}
          </div>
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
