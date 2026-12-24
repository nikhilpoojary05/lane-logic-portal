import StaffNavbar from '../../Component/StaffNavbar';
import SideLayout from '../../Component/SideLayout';

const StaffDash = () => {
  return (
    <SideLayout navbar={<StaffNavbar />}>
        <h1>🚦 Welcome to Staff Dashboard</h1>
        <p>Manage vehicles, evaluate driving tests, and ensure traffic compliance efficiently.</p>

        <div style={sectionStyle}>
          <h2>📋 Driving Test Evaluation</h2>
          <ul>
            <li>Assess driving skills based on real-time conditions.</li>
            <li>Ensure candidates follow traffic rules and road signs.</li>
            <li>Provide feedback for improvement in driving techniques.</li>
          </ul>
        </div>

        <div style={sectionStyle}>
          <h2>🚏 Traffic Sign Monitoring</h2>
          <ul>
            <li>Regularly check traffic signs for visibility and maintenance.</li>
            <li>Ensure proper placement of stop signs, speed limits, and pedestrian crossings.</li>
            <li>Report damaged or missing signs for immediate replacement.</li>
          </ul>
        </div>

        <div style={sectionStyle}>
          <h2>🚗 Vehicle Management</h2>
          <ul>
            <li>Verify vehicle documents before approval.</li>
            <li>Check vehicle conditions for safety compliance.</li>
            <li>Maintain a database of registered vehicles and their status.</li>
          </ul>
        </div>

        <div style={sectionStyle}>
          <h2>⚠️ Traffic Safety Tips</h2>
          <ul>
            <li>✔ Ensure all vehicles meet safety regulations before approval.</li>
            <li>✔ Monitor speed limits and adherence to road signs.</li>
            <li>✔ Educate drivers about responsible road behavior.</li>
            <li>✔ Keep an eye on high-risk areas for potential traffic violations.</li>
          </ul>
        </div>
        <div className="mt-4">


</div>
    </SideLayout>
  );
};

const sectionStyle = {
  background: '#dff9fb',
  padding: '15px',
  marginTop: '20px',
  borderRadius: '8px',
  boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
};

export default StaffDash;
