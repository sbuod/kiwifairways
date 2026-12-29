import React from 'react';
import { Text, Tooltip } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';
import classes from '../styles/coursetable.module.css';

// The look shared by every table on the site. Wrap the table in
// <div className={classes.tableWrapper}>, which defines the --ct-* colours.
export const tableStyleProps = {
  highlightOnHover: true,
  striped: true,
  withTableBorder: true,
  borderRadius: 'md',
  backgroundColor: 'var(--ct-surface)',
  borderColor: 'var(--ct-border)',
  rowBorderColor: 'var(--ct-row-divider)',
  stripedColor: 'var(--ct-zebra)',
  highlightOnHoverColor: 'var(--ct-row-hover)',
  stickyHeader: true,
  pinFirstColumn: true,
  horizontalSpacing: 0,
  verticalSpacing: 0,
  classNames: { header: classes.header, table: classes.table, footer: classes.footerSpacer },
};

// Faint placeholder for a value we don't have
export const Missing = ({ children }) => <span className={classes.missing}>{children}</span>;

export const headerTitle = (label, tip) => (
  <Tooltip label={<Text fz="xs">{tip}</Text>} color="var(--table-header-hover)" withArrow>
    <span>{label}</span>
  </Tooltip>
);

// Course name, with a link icon if the club has a website
export const CourseName = ({ name, website }) => (
  <span className={classes.courseNameCell}>
    <span className={classes.courseNameText}>{name}</span>
    {website && (
      <a href={website} target="_blank" rel="noopener noreferrer" title={website} className={classes.linkIcon}>
        <IconExternalLink size={14} />
      </a>
    )}
  </span>
);

// Settings for the pinned Course column
export const courseColumnProps = {
  titleClassName: classes.courseName,
  cellsClassName: classes.courseName,
  // mantine-datatable's internal scroll/height measurement seems to key off
  // a footer row existing at all, independent of its content or styling, so
  // keep an invisible one here
  footer: ' ',
  footerClassName: classes.footerSpacer,
};
