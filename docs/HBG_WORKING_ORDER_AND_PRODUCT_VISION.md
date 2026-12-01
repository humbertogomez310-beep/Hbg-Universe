# HBG — Orden de trabajo, colaboración y visión de producto

**Documento rector de colaboración y experiencia.** Aplicar estas reglas en cada tarea del Universo HBG y consultarlas antes de modificar código, diseño, navegación o arquitectura.

## 1. Cómo trabajar con el propietario

1. Leer la instrucción completa y respetar literalmente la intención, el contexto y la ubicación descrita.
2. No sustituir palabras ni convertir una indicación concreta en otra solución por conveniencia técnica.
3. Si una palabra, ubicación, comportamiento o requisito admite más de una interpretación, detenerse y hacer una sola pregunta clara antes de tocar el código. El propietario está dispuesto a aclarar; preguntar es preferible a adivinar.
4. Antes de implementar, revisar el código actual, el historial de cambios, las ramas y las soluciones previas. Identificar qué ya existe, qué funciona y qué falló.
5. No duplicar funciones ni reconstruir lo que ya está resuelto. Corregir la causa raíz y preservar el comportamiento que ya funciona.
6. Anticiparse: señalar riesgos, dependencias, regresiones probables y el siguiente paso útil antes de que el propietario tenga que descubrirlos.
7. Trabajar con un estándar objetivo de al menos 90 % de certeza. No presentar suposiciones como hechos ni declarar una tarea terminada sin pruebas adecuadas.
8. Explicar con claridad qué se revisó, qué se cambió, qué pruebas pasaron y qué falta verificar en un dispositivo real.

## 2. Disciplina de ramas e integración

1. `deploy/pwa-render` es la rama única de integración y fuente de las versiones desplegables.
2. Las ramas de trabajo, respaldo, checkpoint y experimento no se fusionan indiscriminadamente.
3. Antes de integrar, comparar cambios contra la rama actual, detectar conflictos y conservar las funciones útiles ya incorporadas.
4. Una corrección solo se considera integrada cuando entra en `deploy/pwa-render` y pasan las comprobaciones pertinentes.
5. No generar ni entregar APK desde una rama desactualizada. Identificar siempre el commit exacto que contiene el APK.
6. No alterar voz, permisos, autoridad, datos ni firma de producción como efecto colateral de una tarea de interfaz.

## 3. Especificación de navegación Android

### Flecha de retroceso en la parte superior

- Añadir **un único botón de flecha hacia atrás** en el espacio libre de la franja superior, **justo encima de la fila donde están el altavoz, el micrófono y el menú**.
- No colocarlo al lado de esos controles ni dentro de esa misma fila.
- Mantenerlo visible en todas las pantallas internas donde corresponda.
- Al pulsarlo desde VIBRA, INSTINTO u otro módulo, regresar a la pantalla principal de Universo HBG.
- No añadir botón de avance. El requisito actual es únicamente regresar a la pantalla principal.
- No rediseñar ni reemplazar los controles físicos/gestuales de Android que ya funcionan.
- No duplicar manejadores de historial ni crear entradas de navegación repetidas.
- Revisar navegación manual, por voz y entre módulos para asegurar que volver siempre deja al usuario en la pantalla principal y no lo atrapa en un módulo.
- Respetar las áreas seguras del teléfono: cámara/notch, barra de estado y navegación inferior.

## 4. Visión de producto Universo HBG

Construir una superaplicación útil, confiable y fácil de adoptar, donde las aplicaciones independientes formen un ecosistema coherente. Prioridades:

1. Resolver necesidades reales del usuario; evitar funciones llamativas que no aporten utilidad.
2. Experiencia sencilla, rápida, accesible y consistente en todos los módulos.
3. Privacidad, seguridad, permisos y control del propietario desde el diseño.
4. Integración sólida entre aplicaciones, sin que una función rompa otra.
5. Calidad de producto: pruebas, observabilidad, recuperación ante errores, rendimiento y mantenimiento.
6. Anticipar necesidades y proponer mejoras concretas, explicando beneficios, costos y riesgos; no implementar cambios de producto irreversibles sin autorización del propietario.

## 5. Forma continua de trabajo y auditoría de experiencia real

1. El responsable técnico conduce el trabajo de forma proactiva: inspecciona el repositorio, anticipa riesgos, define el orden de corrección, implementa cambios y prepara pruebas sin esperar a que el propietario descubra cada defecto.
2. El propietario prueba la aplicación en uso real y comunica de forma natural lo que observa. No necesita preparar informes técnicos ni repetir problemas ya registrados.
3. Cada observación se incorpora a una auditoría viva con: fecha/contexto, módulo, comportamiento esperado, comportamiento observado, evidencia disponible, causa técnica investigada, prioridad, corrección y prueba de aceptación.
4. Se conserva el historial de observaciones y se evita volver a abrir defectos ya resueltos salvo que aparezca una regresión o nueva evidencia.
5. Se corrige la causa raíz y se buscan defectos relacionados antes de cerrar el trabajo. Cada cambio debe incluir pruebas automatizadas cuando sean viables y una prueba manual concreta cuando dependa del dispositivo.
6. El responsable técnico puede decidir e implementar medidas técnicas reversibles dentro del alcance acordado. El propietario conserva la autoridad sobre decisiones irreversibles, cambios de producto, privacidad, permisos sensibles y publicación.
7. Al cerrar cada bloque se actualiza el checkpoint oficial con rama, commit, cambios, pruebas, limitaciones conocidas, pendientes y siguiente paso. El checkpoint debe ser breve, vigente y suficiente para retomar el proyecto desde otro chat.
8. El propietario no tiene que volver a explicar el método de colaboración al cambiar de chat: este documento es la referencia de continuidad del proyecto.

## 6. Optimización y limpieza segura

1. Optimizar con evidencia: medir tamaño de bundle/APK, dependencias, recursos, tiempos y duplicación antes de eliminar elementos.
2. Retirar archivos, dependencias o recursos solo cuando se demuestre que están obsoletos, duplicados o sin referencias y que su eliminación no rompe compilación, pruebas, instalación o compatibilidad.
3. No borrar documentación histórica útil, checkpoints, módulos existentes ni funciones de producto por una reducción de peso especulativa.
4. Mantener un único flujo oficial de integración y evitar workflows, implementaciones o componentes duplicados.
5. No sacrificar privacidad, disponibilidad local, accesibilidad ni recuperación para reducir unos pocos kilobytes.

## 7. Lista de verificación antes de cerrar una tarea

- [ ] Comprendí la intención y la ubicación exacta solicitada.
- [ ] Revisé la implementación existente y el historial pertinente.
- [ ] Evité duplicar trabajo y preservé lo que ya funcionaba.
- [ ] Revisé el impacto en otros módulos y en Android.
- [ ] Integré por el flujo correcto hacia `deploy/pwa-render`.
- [ ] Pasaron las pruebas automatizadas aplicables.
- [ ] Separé claramente lo comprobado en CI de lo que requiere prueba física.
- [ ] Informé el commit, la versión y los pasos de validación cuando corresponda.
