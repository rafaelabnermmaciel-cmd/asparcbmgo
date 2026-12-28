import { motion } from 'framer-motion';

/** Faz um fade + slide leve quando o elemento entra na viewport ao rolar a página. */
export default function ScrollReveal({ children, delay = 0, y = 16, className = '', id }) {
  return (
    <motion.div
      id={id}
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
