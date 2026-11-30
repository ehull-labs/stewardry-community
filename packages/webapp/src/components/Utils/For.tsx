// @ts-nocheck
import PropTypes from 'prop-types';
import React from 'react';

export const For = ({ render, of }) =>
  of.map((item, index) => (
    <React.Fragment key={index}>{render(item, index)}</React.Fragment>
  ));

For.propTypes = {
  of: PropTypes.array.isRequired,
  render: PropTypes.func.isRequired,
};
